import { TEST_DB } from './env';
import { Client } from 'pg';
import { waitForBlocked } from '../src/database/wait-for-blocked';
import { TestApi, Who } from './helpers';

describe('Concurrent decisions and failure recovery', () => {
  const api = new TestApi();
  beforeAll(() => api.start());
  afterAll(() => api.stop());

  /** Holds the row until every decision is waiting on it, so the race is certain and not luck. */
  async function race(id: number, attempts: { who: Who; extra: object }[]) {
    const holder = new Client({ connectionString: TEST_DB });
    await holder.connect();
    try {
      await holder.query('BEGIN');
      await holder.query('SELECT 1 FROM requests WHERE id = $1 FOR UPDATE', [id]);
      const all = Promise.all(attempts.map(({ who, extra }) => api.decide(who, id, 1, extra).then((r) => r)));
      await waitForBlocked(TEST_DB, attempts.length);
      await holder.query('COMMIT');
      return await all;
    } finally {
      await holder.end();
    }
  }
  const approve = { decision: 'APPROVE' };

  it.each([[10000, 'APPROVED', 1], [10001, 'PENDING_STAGE_2', 2]])(
    'C-01 two approvers at once on amount %p: one wins, one gets 409', async (amount, state, stage) => {
      const r = await api.submit(amount as number);
      const results = await race(r.id, [{ who: 'approver1', extra: approve }, { who: 'approver2', extra: approve }]);
      expect(results.map((x) => x.status).sort()).toEqual([201, 409]);
      expect(results.find((x) => x.status === 409)!.body).toMatchObject({ code: 'DECISION_CONFLICT' });
      expect(await api.stored(r.id)).toEqual({ state, stage, version: 2, decisions: 1, audits: 2 });
    });

  it('C-02 approve and reject at once: only the winner is saved', async () => {
    const r = await api.submit(500);
    const results = await race(r.id, [
      { who: 'approver1', extra: approve },
      { who: 'approver2', extra: { decision: 'REJECT', reason: 'Not needed this month' } },
    ]);
    expect(results.map((x) => x.status).sort()).toEqual([201, 409]);
    const winner = results.find((x) => x.status === 201)!;
    expect(await api.stored(r.id)).toMatchObject({ state: winner.body.state, decisions: 1, audits: 2 });
  });

  it('C-03 the same approver in two sessions cannot complete both stages', async () => {
    const r = await api.submit(10001);
    const results = await race(r.id, [{ who: 'approver1', extra: approve }, { who: 'approver1', extra: approve }]);
    expect(results.map((x) => x.status).sort()).toEqual([201, 409]);
    expect(await api.stored(r.id)).toMatchObject({ state: 'PENDING_STAGE_2', decisions: 1, audits: 2 });
  });

  it('C-04 if the audit event cannot be saved, nothing is saved, and a retry works', async () => {
    const r = await api.submit(500);
    const before = await api.stored(r.id);
    await api.db.query(`CREATE FUNCTION fail_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'simulated failure'; END $$`);
    await api.db.query('CREATE TRIGGER fail_audit BEFORE INSERT ON audit_events FOR EACH ROW EXECUTE FUNCTION fail_audit()');
    try {
      const res = await api.decide('approver1', r.id, 1);
      expect(res.status).toBe(500);
      expect(JSON.stringify(res.body)).not.toContain('simulated'); // no internal details leak
      expect(await api.stored(r.id)).toEqual(before);
    } finally {
      await api.db.query('DROP TRIGGER fail_audit ON audit_events; DROP FUNCTION fail_audit();');
    }
    expect((await api.decide('approver1', r.id, 1)).status).toBe(201);
  });

  it('C-05 if saving fails at the very last moment, no misleading audit event is left behind', async () => {
    const r = await api.submit(500);
    const before = await api.stored(r.id);
    // A deferred trigger runs at COMMIT, after the state, decision and audit rows were all written.
    await api.db.query(`CREATE FUNCTION fail_commit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'simulated failure'; END $$`);
    await api.db.query(`CREATE CONSTRAINT TRIGGER fail_commit AFTER UPDATE ON requests
      DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fail_commit()`);
    try {
      expect((await api.decide('approver1', r.id, 1)).status).toBe(500);
      expect(await api.stored(r.id)).toEqual(before);
    } finally {
      await api.db.query('DROP TRIGGER fail_commit ON requests; DROP FUNCTION fail_commit();');
    }
  });
});
