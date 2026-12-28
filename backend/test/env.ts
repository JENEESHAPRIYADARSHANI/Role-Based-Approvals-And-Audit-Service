import '../src/common/config'; // loads .env
// Every test uses the separate test database, never the demo one.
export const TEST_DB =
  process.env.TEST_DATABASE_URL ?? 'postgres://approvals:approvals_local@localhost:5433/approvals_test';
if (!new URL(TEST_DB).pathname.endsWith('_test')) throw new Error('TEST_DATABASE_URL must end in _test.');
process.env.DATABASE_URL = TEST_DB;
process.env.JWT_SECRET ??= 'test-only-secret';
process.env.APPROVAL_THRESHOLD = '10000';
process.env.APP_TIMEZONE = 'Asia/Colombo';
