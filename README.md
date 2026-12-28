# Role-Based Approvals and Audit Service (SE-09)

Requesters submit expense or access requests. Approvers approve or reject them. Requests above 10,000 units need two different approvers. Every successful change is written to an append-only audit log.

**Stack:** NestJS 11, React 19 with Vite 7, PostgreSQL 16, TypeScript 5.9. Exact versions are in `package-lock.json`.

## Setup

You need Node.js 20.19 or newer (tested on 22) and Docker Desktop.

```bash
npm install
docker compose up -d --wait   # PostgreSQL on port 5433
npm run setup                 # creates .env, tables and demo data
npm run dev                   # API on :3000, website on :5173
```

Open http://localhost:5173. To try the API by hand, open Swagger UI at http://localhost:3000/docs: call `POST /auth/login`, copy the `token`, click **Authorize** and paste it.

### Without Docker (locally installed PostgreSQL)

1. Create the app's user and database once. psql asks for your `postgres` password:
   ```bash
   "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -h localhost -p 5432 -f scripts/local-db.sql
   ```
2. Run `npm run setup` if there is no `.env` yet. Then in `.env` change the port in both URLs from `5433` to `5432`:
   ```
   DATABASE_URL=postgres://approvals:approvals_local@localhost:5432/approvals
   TEST_DATABASE_URL=postgres://approvals:approvals_local@localhost:5432/approvals_test
   ```
3. Run `npm run db:reset` to create the tables and demo data, then `npm run dev`.

The `approvals` user may create databases, because the tests create their own `approvals_test`.

## Demo accounts

All are fictional. The password for each is `Demo@1234`.

| Email | Role |
|---|---|
| requester@demo.test | Requester |
| approver1@demo.test | Approver |
| approver2@demo.test | Approver |
| admin@demo.test | Admin |

Seeded requests: 9,999 and 10,000 units (one approval), 10,001 units (two approvals), and one rejected request.

## Commands

| Command | What it does |
|---|---|
| `npm run db:reset` | Deletes everything and loads the demo data again |
| `npm run db:migrate` | Applies new migrations only |
| `npm test` | Runs all tests on a separate `approvals_test` database |
| `npm run demo:conflict` | Shows two simultaneous approvals (keep `npm run dev` running) |
| `npm run build` | Builds the API and website |

## See the conflict in the browser

1. Log in as Approver 1 in one tab and Approver 2 in another. Each tab keeps its own login.
2. Open REQ-000003 in both tabs.
3. Approve in the first tab, then approve in the second. The second gets a conflict message and nothing is overwritten.

## Documents

- [Entity relationship diagram](docs/ERD.png): the database tables and how they connect
- [Permission matrix](docs/PERMISSION_MATRIX.md): what each role can and cannot do
- [Audit event sample](docs/AUDIT_EVENT_SAMPLE.md): what an audit log entry looks like
- [Test evidence](docs/TEST_EVIDENCE.md): automated test results and requirement-to-test mapping
- [API test report](docs/API_TEST_REPORT.md): 67 API checks run against the live API, as in Swagger UI

## Assumptions

- "Assigned approver" means everyone who may decide the current stage. At stage 1 that is every approver. After one approves stage 1, only the others remain. This allows two approvers to compete for one stage, as the brief describes.
- Each user has one role. Only requesters submit requests.
- Currency is not specified, so amounts are plain units.
- A "meaningful" reason has 10 to 500 characters and at least two words.
- Date filters use the Asia/Colombo calendar day (`APP_TIMEZONE`).
- The number of stages is fixed when a request is submitted. Changing the threshold later does not affect old requests.

## Known limitations
- Didn't do the Approval state diagram
- Role changes are not in the audit log. It covers submissions and decisions, as the brief asks.
- The API uses the database owner account. The owner could remove the audit triggers, so production should use a separate account with only the permissions it needs.
- There is no login rate limit, password reset or email notification.
- Logging out removes the token from the browser, but the token stays valid until it expires (8 hours).
- If only one approver exists, a request above 10,000 waits at stage 2 until another is added.
- The inbox updates when it is refreshed, not live.

## AI assistance

I have less experience with some documents that requied for this submission and I got the help from AI to do it.