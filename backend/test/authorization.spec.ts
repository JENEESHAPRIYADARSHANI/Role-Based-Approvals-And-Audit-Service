import { TestApi, Who } from './helpers';

describe('Authorization through the API', () => {
  const api = new TestApi();
  beforeAll(() => api.start());
  afterAll(() => api.stop());

  it('A-01 a requester cannot approve their own request', async () => {
    const r = await api.submit(500);
    const before = await api.stored(r.id);
    const res = await api.decide('requester', r.id, 1);
    expect([res.status, res.body.code]).toEqual([403, 'SELF_APPROVAL']);
    expect(await api.stored(r.id)).toEqual(before);
  });

  it('A-02 self-approval is refused even after the requester becomes an approver', async () => {
    const r = await api.submit(500);
    const me = (await api.call('get', '/auth/me', 'requester')).body;
    expect((await api.call('patch', `/users/${me.id}/role`, 'admin', { role: 'APPROVER' })).status).toBe(200);
    try {
      const inbox = await api.call('get', '/approvals/inbox', 'requester'); // same token, new role at once
      expect(inbox.status).toBe(200);
      expect(inbox.body.some((x: any) => x.id === r.id)).toBe(false);
      const res = await api.decide('requester', r.id, 1);
      expect([res.status, res.body.code]).toEqual([403, 'SELF_APPROVAL']);
      expect(await api.stored(r.id)).toMatchObject({ state: 'PENDING_STAGE_1', decisions: 0, audits: 1 });
    } finally {
      await api.call('patch', `/users/${me.id}/role`, 'admin', { role: 'REQUESTER' });
    }
  });

  it('A-03 the database itself refuses self-approval and a repeated approver', async () => {
    const r = await api.submit(20000);
    const insert = (approverId: number, stage: number) =>
      api.db.query(
        `INSERT INTO approval_decisions (request_id, requester_id, approver_id, stage, decision) VALUES ($1, $2, $3, $4, 'APPROVE')`,
        [r.id, r.requesterId, approverId, stage]);
    await expect(insert(r.requesterId, 1)).rejects.toThrow('no_self_approval');
    await api.decide('approver1', r.id, 1);
    const [{ id }] = await api.db.query(`SELECT id FROM users WHERE email = 'approver1@demo.test'`);
    await expect(insert(id, 2)).rejects.toThrow('distinct_approvers');
  });

  const body = { category: 'EXPENSE', amount: 10, reason: 'Some valid reason' };
  // [method, path, body, who is allowed]
  const matrix: ['get' | 'post' | 'patch', string, object | undefined, Who[]][] = [
    ['post', '/requests', body, ['requester']],
    ['get', '/requests/mine', undefined, ['requester']],
    ['get', '/requests', undefined, ['admin']],
    ['get', '/approvals/inbox', undefined, ['approver1']],
    ['get', '/audit', undefined, ['admin']],
    ['get', '/users', undefined, ['admin']],
    ['patch', '/users/2/role', { role: 'APPROVER' }, ['admin']],
  ];
  it.each(matrix)('A-04 permission matrix: %s %s', async (method, path, payload, allowed) => {
    expect((await api.call(method, path, undefined, payload)).status).toBe(401);
    for (const who of ['requester', 'approver1', 'admin'] as Who[]) {
      const { status } = await api.call(method, path, who, payload);
      if (allowed.includes(who)) expect(status).toBeLessThan(300);
      else expect(status).toBe(403);
    }
  });

  it('A-05 an admin cannot decide requests', async () => {
    const r = await api.submit(500);
    const res = await api.decide('admin', r.id, 1);
    expect([res.status, res.body.code]).toEqual([403, 'ROLE_NOT_ALLOWED']);
    expect(await api.stored(r.id)).toMatchObject({ decisions: 0, audits: 1 });
  });

  it('A-06 a requester cannot read another requester\'s request', async () => {
    await api.db.query(`INSERT INTO users (name, email, password_hash, role_id)
      SELECT 'Other', 'other@demo.test', password_hash, role_id FROM users WHERE email = 'requester@demo.test'`);
    const r = await api.submit(500);
    const mine = api.tokens.requester;
    api.tokens.requester = await api.login('other@demo.test');
    try {
      expect((await api.call('get', `/requests/${r.id}`, 'requester')).status).toBe(404);
      expect((await api.call('get', `/requests/${r.id}/history`, 'requester')).status).toBe(404);
      expect((await api.call('get', '/requests/mine', 'requester')).body).toEqual([]);
    } finally {
      api.tokens.requester = mine;
    }
    expect((await api.call('get', `/requests/${r.id}/history`, 'requester')).status).toBe(200);
  });

  it('A-07 wrong password, fake token and bad ids are handled safely', async () => {
    expect((await api.call('post', '/auth/login', undefined, { email: 'admin@demo.test', password: 'wrong' })).status).toBe(401);
    const real = api.tokens.admin;
    api.tokens.admin = `${real.slice(0, -4)}AAAA`;
    expect((await api.call('get', '/audit', 'admin')).status).toBe(401);
    api.tokens.admin = real;
    expect((await api.call('get', '/requests/99999999999', 'admin')).status).toBe(400);
    expect((await api.call('get', '/requests/999999', 'admin')).status).toBe(404);
  });

  it('A-08 an admin cannot change their own role', async () => {
    const me = (await api.call('get', '/auth/me', 'admin')).body;
    expect((await api.call('patch', `/users/${me.id}/role`, 'admin', { role: 'REQUESTER' })).status).toBe(403);
  });
});
