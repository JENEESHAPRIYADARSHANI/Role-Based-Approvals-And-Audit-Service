import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

if (existsSync('.env')) {
  console.log('.env already exists, keeping it.');
} else {
  const secret = randomBytes(32).toString('hex');
  writeFileSync('.env', readFileSync('.env.example', 'utf8').replace('JWT_SECRET=', `JWT_SECRET=${secret}`));
  console.log('Created .env with a random JWT secret.');
}
