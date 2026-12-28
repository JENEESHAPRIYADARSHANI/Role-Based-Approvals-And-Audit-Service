import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { getConfig } from '../common/config';
import { migrate, rebuild } from './migrate';
import { DEMO_PASSWORD, seed } from './seed';

async function main() {
  const { databaseUrl } = getConfig();
  if (process.argv[2] === 'migrate') {
    const applied = await migrate(databaseUrl);
    console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Database is already up to date.');
    return;
  }
  if (process.argv[2] !== 'reset') throw new Error('Use "migrate" or "reset".');
  await rebuild(databaseUrl);
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  await seed(app);
  await app.close();
  console.log(`Database reset: 4 users and 4 requests. Password for every demo user: ${DEMO_PASSWORD}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
