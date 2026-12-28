import { INestApplicationContext } from '@nestjs/common';
import { hash } from 'bcryptjs';
import { RequestsService } from '../requests/requests.service';
import { UsersService } from '../users/users.service';
import { DatabaseService } from './database.service';

export const DEMO_PASSWORD = 'Demo@1234'; // fictional, local demo accounts only

const USERS = [
  ['Jenshi', 'requester@demo.test', 'REQUESTER'],
  ['Jenu', 'approver1@demo.test', 'APPROVER'],
  ['Anton', 'approver2@demo.test', 'APPROVER'],
  ['Jeneesha', 'admin@demo.test', 'ADMIN'],
];

export async function seedUsers(db: DatabaseService): Promise<void> {
  const passwordHash = await hash(DEMO_PASSWORD, 10);
  for (const [name, email, role] of USERS) {
    await db.query(
      'INSERT INTO users (name, email, password_hash, role_id) SELECT $1, $2, $3, id FROM roles WHERE name = $4',
      [name, email, passwordHash, role],
    );
  }
}

/** Uses the real services, so seeded rows follow the same rules and get real audit events. */
export async function seed(app: INestApplicationContext): Promise<void> {
  await seedUsers(app.get(DatabaseService));
  const users = app.get(UsersService);
  const requests = app.get(RequestsService);
  const requester = (await users.findByEmail('requester@demo.test'))!;
  const approver = (await users.findByEmail('approver1@demo.test'))!;

  await requests.submit(requester, { category: 'EXPENSE', amount: 9999, reason: 'Laptop repair for the design team' });
  await requests.submit(requester, { category: 'EXPENSE', amount: 10000, reason: 'Conference tickets for two engineers' });
  await requests.submit(requester, { category: 'ACCESS', amount: 10001, reason: 'Yearly licence for the reporting system' });
  const rejected = await requests.submit(requester, { category: 'ACCESS', amount: 2500, reason: 'Admin access to the staging server' });
  await requests.decide(approver, rejected.id, {
    decision: 'REJECT',
    reason: 'Please ask for read-only access instead',
    expectedVersion: rejected.version,
  });
}
