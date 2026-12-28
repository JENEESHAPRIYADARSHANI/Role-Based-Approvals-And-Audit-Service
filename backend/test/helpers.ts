import { TEST_DB } from './env';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { DatabaseService } from '../src/database/database.service';
import { rebuild } from '../src/database/migrate';
import { DEMO_PASSWORD, seedUsers } from '../src/database/seed';

export type Who = 'requester' | 'approver1' | 'approver2' | 'admin';

export class TestApi {
  app: INestApplication;
  db: DatabaseService;
  tokens = {} as Record<Who, string>;

  async start() {
    await rebuild(TEST_DB); // each test file starts with empty tables
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    this.app = module.createNestApplication({ logger: false });
    setupApp(this.app);
    await this.app.listen(0);
    this.db = this.app.get(DatabaseService);
    await seedUsers(this.db);
    for (const who of ['requester', 'approver1', 'approver2', 'admin'] as Who[]) {
      this.tokens[who] = await this.login(`${who}@demo.test`);
    }
  }

  stop = () => this.app.close();

  async login(email: string): Promise<string> {
    const res = await request(this.app.getHttpServer()).post('/auth/login').send({ email, password: DEMO_PASSWORD });
    return res.body.token;
  }

  call(method: 'get' | 'post' | 'patch' | 'put' | 'delete', path: string, who?: Who, body?: object) {
    const req = request(this.app.getHttpServer())[method](path);
    if (who) req.set('Authorization', `Bearer ${this.tokens[who]}`);
    return body ? req.send(body) : req;
  }

  async submit(amount: number) {
    const res = await this.call('post', '/requests', 'requester', {
      category: 'EXPENSE', amount, reason: 'Test request for the approval flow',
    });
    expect(res.status).toBe(201);
    return res.body;
  }

  decide(who: Who, id: number, expectedVersion: number, extra: object = { decision: 'APPROVE' }) {
    return this.call('post', `/requests/${id}/decisions`, who, { expectedVersion, ...extra });
  }

  /** What is really stored, read directly from the database. */
  async stored(id: number) {
    const [row] = await this.db.query(
      `SELECT state, current_stage AS stage, version,
              (SELECT count(*)::int FROM approval_decisions WHERE request_id = $1) AS decisions,
              (SELECT count(*)::int FROM audit_events WHERE request_id = $1) AS audits
         FROM requests WHERE id = $1`, [id]);
    return row;
  }
}
