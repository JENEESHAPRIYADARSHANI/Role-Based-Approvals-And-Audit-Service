import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';

// The .env file sits in the repository root, two levels above both src/common and dist/common.
loadEnv({ path: resolve(__dirname, '../../../.env'), quiet: true });

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing. Run "npm run setup" from the project root.`);
  return value;
}

export function getConfig() {
  const threshold = Number(process.env.APPROVAL_THRESHOLD ?? 10000);
  if (!(threshold > 0)) throw new Error('APPROVAL_THRESHOLD must be a positive number.');
  return {
    databaseUrl: required('DATABASE_URL'),
    jwtSecret: required('JWT_SECRET'),
    port: Number(process.env.PORT ?? 3000),
    threshold,
    timezone: process.env.APP_TIMEZONE ?? 'Asia/Colombo',
  };
}
