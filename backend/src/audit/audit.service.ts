import { Injectable } from '@nestjs/common';
import { PoolClient } from 'pg';
import { getConfig } from '../common/config';
import { CurrentUser, RequestState } from '../common/types';
import { DatabaseService } from '../database/database.service';
import { AuditQuery } from './audit.dto';

const SELECT_EVENT = `
  SELECT a.id, a.request_id AS "requestId", r.reference, a.actor_id AS "actorId", u.name AS "actorName",
         a.actor_role AS "actorRole", a.action, a.previous_state AS "previousState",
         a.new_state AS "newState", a.created_at AS "timestamp"
  FROM audit_events a
  JOIN requests r ON r.id = a.request_id
  JOIN users u ON u.id = a.actor_id`;

@Injectable()
export class AuditService {
  constructor(private readonly db: DatabaseService) {}

  /** Needs the caller's transaction client, so an event can only be saved together with its change. */
  async record(
    client: PoolClient,
    actor: CurrentUser,
    requestId: number,
    action: 'SUBMITTED' | 'APPROVED' | 'REJECTED',
    previousState: RequestState | null,
    newState: RequestState,
  ): Promise<void> {
    await client.query(
      `INSERT INTO audit_events (request_id, actor_id, actor_role, action, previous_state, new_state)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [requestId, actor.id, actor.role, action, previousState, newState],
    );
  }

  forRequest(requestId: number) {
    return this.db.query(`${SELECT_EVENT} WHERE a.request_id = $1 ORDER BY a.id`, [requestId]);
  }

  async search(query: AuditQuery) {
    const where = `WHERE ($1::text IS NULL OR a.new_state = $1)
                     AND ($2::date IS NULL OR (a.created_at AT TIME ZONE $3)::date = $2)`;
    const filters = [query.state ?? null, query.date ?? null, getConfig().timezone];
    const [{ total }] = await this.db.query(`SELECT count(*)::int AS total FROM audit_events a ${where}`, filters);
    const items = await this.db.query(`${SELECT_EVENT} ${where} ORDER BY a.id DESC LIMIT $4 OFFSET $5`, [
      ...filters,
      query.pageSize,
      (query.page - 1) * query.pageSize,
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }
}
