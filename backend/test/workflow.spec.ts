import { TestApi } from './helpers';

describe('Request and approval workflow', () => {
  const api = new TestApi();
  beforeAll(() => api.start());
  afterAll(() => api.stop());

  it.each([9999, 10000])('W-01 amount %p is approved by one approver', async (amount) => {
    const r = await api.submit(amount);
    expect(r).toMatchObject({ state: 'PENDING_STAGE_1', requiredStages: 1, currentStage: 1 });
    expect(r.reference).toMatch(/^REQ-\d{6}$/);
    expect(r.assignedApprovers).toEqual(['Jenu', 'Anton']);
    const res = await api.decide('approver1', r.id, 1);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ state: 'APPROVED', assignedApprovers: [] });
    expect(await api.stored(r.id)).toEqual({ state: 'APPROVED', stage: 1, version: 2, decisions: 1, audits: 2 });
  });

  it('W-02 amount 10001 needs two different approvers', async () => {
    const r = await api.submit(10001);
    const first = await api.decide('approver1', r.id, 1);
    expect(first.body).toMatchObject({ state: 'PENDING_STAGE_2', currentStage: 2, assignedApprovers: ['Anton'] });

    const again = await api.decide('approver1', r.id, 2);
    expect([again.status, again.body.code]).toEqual([403, 'SECOND_APPROVER_REQUIRED']);
    expect(await api.stored(r.id)).toEqual({ state: 'PENDING_STAGE_2', stage: 2, version: 2, decisions: 1, audits: 2 });

    const second = await api.decide('approver2', r.id, 2);
    expect(second.body.state).toBe('APPROVED');
    expect(await api.stored(r.id)).toEqual({ state: 'APPROVED', stage: 2, version: 3, decisions: 2, audits: 3 });
  });

  it('W-03 rejecting needs a reason and ends the request', async () => {
    const r = await api.submit(10001);
    for (const reason of [undefined, '', '            ', 'no']) {
      const res = await api.decide('approver1', r.id, 1, { decision: 'REJECT', reason });
      expect([res.status, res.body.code]).toEqual([400, 'VALIDATION_FAILED']);
    }
    expect(await api.stored(r.id)).toMatchObject({ state: 'PENDING_STAGE_1', decisions: 0, audits: 1 });

    const res = await api.decide('approver1', r.id, 1, { decision: 'REJECT', reason: 'The budget is already used' });
    expect(res.body.state).toBe('REJECTED');
    const late = await api.decide('approver2', r.id, 2);
    expect([late.status, late.body.code]).toEqual([409, 'DECISION_CONFLICT']);

    const mine = await api.call('get', '/requests/mine', 'requester');
    expect(mine.body.find((x: any) => x.id === r.id).rejectionReason).toBe('The budget is already used');
  });

  it('W-04 inbox shows only requests this approver can decide', async () => {
    const r = await api.submit(20000);
    const has = async (who: 'approver1' | 'approver2') =>
      (await api.call('get', '/approvals/inbox', who)).body.some((x: any) => x.id === r.id);
    expect([await has('approver1'), await has('approver2')]).toEqual([true, true]);
    await api.decide('approver1', r.id, 1);
    expect([await has('approver1'), await has('approver2')]).toEqual([false, true]);
    await api.decide('approver2', r.id, 2);
    expect([await has('approver1'), await has('approver2')]).toEqual([false, false]);
  });

  it.each([
    ['zero amount', { amount: 0 }],
    ['negative amount', { amount: -5 }],
    ['three decimals', { amount: 1.234 }],
    ['text amount', { amount: '100' }],
    ['unknown category', { category: 'TRAVEL' }],
    ['blank reason', { reason: '               ' }],
    ['one-word reason', { reason: 'aaaaaaaaaaaaaaaa' }],
    ['extra field', { state: 'APPROVED' }],
  ])('W-05 submission is refused: %s', async (_name, change) => {
    const count = async () => (await api.db.query('SELECT (SELECT count(*) FROM requests) r, (SELECT count(*) FROM audit_events) a'))[0];
    const before = await count();
    const res = await api.call('post', '/requests', 'requester', {
      category: 'EXPENSE', amount: 100, reason: 'A valid reason here', ...change,
    });
    expect([res.status, res.body.code]).toEqual([400, 'VALIDATION_FAILED']);
    expect(await count()).toEqual(before);
  });

  it('W-06 admin filters by category, stage, state and date', async () => {
    const r = await api.submit(50000);
    await api.decide('approver1', r.id, 1);
    // 19:00 UTC on 1 March is already 2 March in Colombo.
    await api.db.query(`UPDATE requests SET submitted_at = '2026-03-01T19:00:00Z' WHERE id = $1`, [r.id]);
    const ids = async (q: string) => (await api.call('get', `/requests?${q}`, 'admin')).body.items.map((x: any) => x.id);
    expect(await ids('category=EXPENSE&stage=2&state=PENDING_STAGE_2&date=2026-03-02')).toEqual([r.id]);
    expect(await ids('date=2026-03-01')).toEqual([]);
    expect(await ids('category=ACCESS&date=2026-03-02')).toEqual([]);
    expect((await api.call('get', '/requests?date=2026-02-30', 'admin')).status).toBe(400);
    expect((await api.call('get', '/requests?state=DONE', 'admin')).status).toBe(400);
  });
});
