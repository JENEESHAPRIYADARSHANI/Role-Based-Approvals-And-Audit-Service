import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { getConfig } from '../common/config';
import { conflict, forbidden, notFound } from '../common/errors';
import { CurrentUser } from '../common/types';
import { DatabaseService } from '../database/database.service';
import { nextState, requiredStages } from './approval-rules';
import { DecideDto, RequestQuery, SubmitRequestDto } from './requests.dto';

/** An approver is eligible when the request is pending, is not theirs, and they have not decided it before. */
const ELIGIBLE = (userId: string) => `
  r.state IN ('PENDING_STAGE_1', 'PENDING_STAGE_2')
  AND r.requester_id <> ${userId}
  AND NOT EXISTS (SELECT 1 FROM approval_decisions d WHERE d.request_id = r.id AND d.approver_id = ${userId})`;

const SELECT_REQUEST = `
  SELECT r.id, r.reference, r.category, r.amount::float8 AS amount, r.reason, r.state,
         r.current_stage AS "currentStage", r.required_stages AS "requiredStages", r.version,
         r.submitted_at AS "submittedAt", r.requester_id AS "requesterId", q.name AS "requesterName",
         -- Everyone who may decide the current stage. Empty once the request is finished.
         ARRAY(SELECT u.name FROM users u JOIN roles ro ON ro.id = u.role_id
               WHERE ro.name = 'APPROVER' AND ${ELIGIBLE('u.id')} ORDER BY u.id) AS "assignedApprovers",
         (SELECT d.reason FROM approval_decisions d
           WHERE d.request_id = r.id AND d.decision = 'REJECT') AS "rejectionReason"
  FROM requests r
  JOIN users q ON q.id = r.requester_id`;

const conflictError = () =>
  conflict('DECISION_CONFLICT', 'Someone else already decided this stage. Your decision was not saved. Refresh to see the latest state.');

@Injectable()
export class RequestsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  async submit(requester: CurrentUser, body: SubmitRequestDto) {
    const stages = requiredStages(body.amount, getConfig().threshold);
    const id = await this.db.transaction(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO requests (requester_id, category, amount, reason, required_stages)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [requester.id, body.category, body.amount, body.reason, stages],
      );
      await this.audit.record(client, requester, rows[0].id, 'SUBMITTED', null, 'PENDING_STAGE_1');
      return rows[0].id as number;
    });
    return this.load(id);
  }

  async decide(approver: CurrentUser, id: number, body: DecideDto) {
    const request = (await this.db.query('SELECT * FROM requests WHERE id = $1', [id]))[0];

    // 1. Permission checks. Self-approval comes first, so it is refused whatever role the user has now.
    if (request?.requester_id === approver.id) throw forbidden('SELF_APPROVAL', 'You cannot decide your own request.');
    if (approver.role !== 'APPROVER') throw forbidden('ROLE_NOT_ALLOWED', 'Only approvers can decide requests.');
    if (!request) throw notFound('Request not found.');

    // 2. Is the approver looking at the latest version?
    if (request.state === 'APPROVED' || request.state === 'REJECTED' || request.version !== body.expectedVersion) {
      throw conflictError();
    }

    // 3. Stage two needs a different person from stage one.
    const [earlier] = await this.db.query('SELECT 1 FROM approval_decisions WHERE request_id = $1 AND approver_id = $2', [id, approver.id]);
    if (earlier) throw forbidden('SECOND_APPROVER_REQUIRED', 'You approved an earlier stage. A different approver must decide this one.');

    const stage: number = request.current_stage;
    const newState = nextState(body.decision, stage, request.required_stages);

    // 4. Change the state, save the decision and write the audit event together, or not at all.
    try {
      await this.db.transaction(async (client) => {
        // Only one of two competing updates can still match this version. The other changes 0 rows.
        const updated = await client.query(
          `UPDATE requests
              SET state = $1, current_stage = $2, version = version + 1, updated_at = now()
            WHERE id = $3 AND version = $4 AND state = $5`,
          [newState, newState === 'PENDING_STAGE_2' ? 2 : stage, id, body.expectedVersion, request.state],
        );
        if (updated.rowCount === 0) throw conflictError();

        await client.query(
          `INSERT INTO approval_decisions (request_id, requester_id, approver_id, stage, decision, reason)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [id, request.requester_id, approver.id, stage, body.decision, body.reason ?? null],
        );
        const action = body.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
        await this.audit.record(client, approver, id, action, request.state, newState);
      });
    } catch (error: any) {
      // 23505 = unique violation: the database constraints are the second line of defence.
      if (error?.code === '23505') throw conflictError();
      throw error;
    }
    return this.load(id);
  }

  inbox(approver: CurrentUser) {
    return this.db.query(`${SELECT_REQUEST} WHERE ${ELIGIBLE('$1')} ORDER BY r.submitted_at, r.id`, [approver.id]);
  }

  mine(requester: CurrentUser) {
    return this.db.query(`${SELECT_REQUEST} WHERE r.requester_id = $1 ORDER BY r.id DESC`, [requester.id]);
  }

  async search(query: RequestQuery) {
    const where = `WHERE ($1::text IS NULL OR r.category = $1)
                     AND ($2::int IS NULL OR r.current_stage = $2)
                     AND ($3::text IS NULL OR r.state = $3)
                     AND ($4::date IS NULL OR (r.submitted_at AT TIME ZONE $5)::date = $4)`;
    const filters = [query.category ?? null, query.stage ?? null, query.state ?? null, query.date ?? null, getConfig().timezone];
    const [{ total }] = await this.db.query(`SELECT count(*)::int AS total FROM requests r ${where}`, filters);
    const items = await this.db.query(`${SELECT_REQUEST} ${where} ORDER BY r.id DESC LIMIT $6 OFFSET $7`, [
      ...filters,
      query.pageSize,
      (query.page - 1) * query.pageSize,
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }

  async findOne(user: CurrentUser, id: number) {
    await this.assertCanRead(user, id);
    return this.load(id);
  }

  async history(user: CurrentUser, id: number) {
    await this.assertCanRead(user, id);
    return this.audit.forRequest(id);
  }

  /** Admins read everything, requesters their own, approvers what they can decide or have decided. */
  private async assertCanRead(user: CurrentUser, id: number) {
    const [row] = await this.db.query(
      `SELECT r.requester_id AS "requesterId", (${ELIGIBLE('$2')}) AS eligible,
              EXISTS (SELECT 1 FROM approval_decisions d WHERE d.request_id = r.id AND d.approver_id = $2) AS decided
         FROM requests r WHERE r.id = $1`,
      [id, user.id],
    );
    const allowed =
      row &&
      (user.role === 'ADMIN' || row.requesterId === user.id || (user.role === 'APPROVER' && (row.eligible || row.decided)));
    // The same answer for "missing" and "not yours", so nobody can discover other people's requests.
    if (!allowed) throw notFound('Request not found.');
  }

  private async load(id: number) {
    return (await this.db.query(`${SELECT_REQUEST} WHERE r.id = $1`, [id]))[0];
  }
}
