# API test report

**Result: 67 of 67 checks passed, 0 failed.** The automated suite (`npm test`) also passed: 61 of 61.

Tested on 28 December 2026 with Node.js 22 and PostgreSQL 18.1 installed locally (no Docker).

## What was tested and how

Every check from the Swagger test guide was run against the real API over HTTP: the same calls you make in Swagger UI at http://localhost:3000/docs. Each check logs in as a demo user, sends one request, and compares the status code, the error `code` and the key fields of the response with what is expected.

The run used a separate database, `approvals_apitest`, loaded with the standard demo data by `npm run db:reset`, so the app's own `approvals` database was not changed. That database was deleted afterwards.

### Demo accounts

All passwords are `Demo@1234`.

| Name | Email | Role |
|---|---|---|
| Jenshi | requester@demo.test | Requester |
| Jenu | approver1@demo.test | Approver |
| Anton | approver2@demo.test | Approver |
| Jeneesha | admin@demo.test | Admin |

Request ids 1 to 4 are the demo requests. The ids 5 and above in the tables were created during the run.

### Summary

| Area | Checks | Passed |
|---|---|---|
| Login | 6 | 6 |
| Submit | 4 | 4 |
| Validation | 12 | 12 |
| Roles | 7 | 7 |
| One approval | 5 | 5 |
| Two approvals | 4 | 4 |
| Reject | 4 | 4 |
| Version and conflicts | 4 | 4 |
| History and audit | 12 | 12 |
| Admin users | 7 | 7 |
| Ownership | 2 | 2 |
| **Total** | **67** | **67** |

## Results

### Login

Logging in, and calls with no token or a fake token.

| ID | Check | As | Request | Expected | Actual | Result |
|---|---|---|---|---|---|---|
| L-01 | Correct email and password | (not logged in) | `POST /auth/login`<br>`{"email": "requester@demo.test", "password": "Demo@1234"}` | 200, token, name Jenshi, role REQUESTER, no password in response | 200, token present, name Jenshi, role REQUESTER | Pass |
| L-02 | Wrong password | (not logged in) | `POST /auth/login`<br>`{"email": "requester@demo.test", "password": "wrong"}` | 401 BAD_CREDENTIALS | 401 BAD_CREDENTIALS | Pass |
| L-03 | Unknown email | (not logged in) | `POST /auth/login`<br>`{"email": "nobody@demo.test", "password": "Demo@1234"}` | 401 BAD_CREDENTIALS (same as wrong password) | 401 BAD_CREDENTIALS | Pass |
| L-04 | Call GET /auth/me without a token | (not logged in) | `GET /auth/me` | 401 NOT_LOGGED_IN | 401 NOT_LOGGED_IN | Pass |
| L-05 | Call GET /auth/me with a made-up token | Fake | `GET /auth/me` | 401 NOT_LOGGED_IN | 401 NOT_LOGGED_IN | Pass |
| L-06 | GET /auth/me with a valid token | Jeneesha | `GET /auth/me` | 200, name Jeneesha, role ADMIN | 200, name Jeneesha, role ADMIN | Pass |

### Submit

Creating requests, including the 10,000 threshold.

| ID | Check | As | Request | Expected | Actual | Result |
|---|---|---|---|---|---|---|
| S-01 | Submit a request of 500 | Jenshi | `POST /requests`<br>`{"category": "EXPENSE", "amount": 500, "reason": "Office chairs"}` | 201, PENDING_STAGE_1, requiredStages 1, version 1 | 201, PENDING_STAGE_1, requiredStages 1, version 1, id 5 | Pass |
| S-02 | Amount exactly 10,000 (the threshold) | Jenshi | `POST /requests`<br>`{"category": "EXPENSE", "amount": 10000, "reason": "Threshold check"}` | 201, requiredStages 1 | 201, requiredStages 1 | Pass |
| S-03 | Amount 10,000.01 (just above the threshold) | Jenshi | `POST /requests`<br>`{"category": "EXPENSE", "amount": 10000.01, "reason": "Just above threshold"}` | 201, requiredStages 2 | 201, requiredStages 2 | Pass |
| S-04 | List my own requests | Jenshi | `GET /requests/mine` | 200, all of Jenshi's requests (4 demo + 3 new = 7) | 200, 7 requests | Pass |

### Validation

Bad input must be refused with 400 and nothing saved. A reason must be 10 to 500 characters and contain at least two words.

| ID | Check | As | Request | Expected | Actual | Result |
|---|---|---|---|---|---|---|
| V-01 | Negative amount | Jenshi | `POST /requests`<br>`{"category": "EXPENSE", "amount": -5, "reason": "Negative"}` | 400 VALIDATION_FAILED | 400 VALIDATION_FAILED | Pass |
| V-02 | Amount of zero | Jenshi | `POST /requests`<br>`{"category": "EXPENSE", "amount": 0, "reason": "Zero"}` | 400 VALIDATION_FAILED | 400 VALIDATION_FAILED | Pass |
| V-03 | Amount with 3 decimal places | Jenshi | `POST /requests`<br>`{"category": "EXPENSE", "amount": 10.555, "reason": "Decimals"}` | 400 VALIDATION_FAILED | 400 VALIDATION_FAILED | Pass |
| V-04 | Unknown category | Jenshi | `POST /requests`<br>`{"category": "FOOD", "amount": 50, "reason": "Lunch"}` | 400 VALIDATION_FAILED | 400 VALIDATION_FAILED | Pass |
| V-05 | Empty reason | Jenshi | `POST /requests`<br>`{"category": "EXPENSE", "amount": 50, "reason": ""}` | 400 VALIDATION_FAILED | 400 VALIDATION_FAILED | Pass |
| V-06 | Reason of spaces only | Jenshi | `POST /requests`<br>`{"category": "EXPENSE", "amount": 50, "reason": "     "}` | 400 VALIDATION_FAILED | 400 VALIDATION_FAILED | Pass |
| V-07 | Missing amount | Jenshi | `POST /requests`<br>`{"category": "EXPENSE", "reason": "No amount"}` | 400 VALIDATION_FAILED | 400 VALIDATION_FAILED | Pass |
| V-08 | Amount sent as text | Jenshi | `POST /requests`<br>`{"category": "EXPENSE", "amount": "500", "reason": "Text amount"}` | 400 VALIDATION_FAILED | 400 VALIDATION_FAILED | Pass |
| V-09 | Extra field "state": "APPROVED" | Jenshi | `POST /requests`<br>`{"category": "EXPENSE", "amount": 50, "reason": "Sneaky", "state": "APPROVED"}` | 400 VALIDATION_FAILED | 400 VALIDATION_FAILED | Pass |
| V-10 | Request id that is not a number | Jenshi | `GET /requests/abc` | 400 VALIDATION_FAILED | 400 VALIDATION_FAILED | Pass |
| V-11 | Reason of one word only | Jenshi | `POST /requests`<br>`{"category": "EXPENSE", "amount": 50, "reason": "Stationeries"}` | 400 VALIDATION_FAILED | 400 VALIDATION_FAILED | Pass |
| V-12 | Reason shorter than 10 characters | Jenshi | `POST /requests`<br>`{"category": "EXPENSE", "amount": 50, "reason": "Race test"}` | 400 VALIDATION_FAILED | 400 VALIDATION_FAILED | Pass |

### Roles

Each role may only call its own endpoints.

| ID | Check | As | Request | Expected | Actual | Result |
|---|---|---|---|---|---|---|
| R-01 | Requester lists all users | Jenshi | `GET /users` | 403 | 403 ROLE_NOT_ALLOWED | Pass |
| R-02 | Requester opens the approver inbox | Jenshi | `GET /approvals/inbox` | 403 | 403 ROLE_NOT_ALLOWED | Pass |
| R-03 | Requester reads the audit log | Jenshi | `GET /audit` | 403 | 403 ROLE_NOT_ALLOWED | Pass |
| R-04 | Requester approves their own request | Jenshi | `POST /requests/5/decisions`<br>`{"decision": "APPROVE", "expectedVersion": 1}` | 403 SELF_APPROVAL | 403 SELF_APPROVAL | Pass |
| R-05 | Approver submits a request | Jenu | `POST /requests`<br>`{"category": "EXPENSE", "amount": 50, "reason": "Approver submitting"}` | 403 | 403 ROLE_NOT_ALLOWED | Pass |
| R-06 | Admin approves a request | Jeneesha | `POST /requests/5/decisions`<br>`{"decision": "APPROVE", "expectedVersion": 1}` | 403 ROLE_NOT_ALLOWED | 403 ROLE_NOT_ALLOWED | Pass |
| R-07 | Approver reads the audit log | Jenu | `GET /audit` | 403 | 403 ROLE_NOT_ALLOWED | Pass |

### One approval

A request of 10,000 or less is approved by one approver.

| ID | Check | As | Request | Expected | Actual | Result |
|---|---|---|---|---|---|---|
| D-01 | Request 5 is in Jenu's inbox | Jenu | `GET /approvals/inbox` | 200, list includes request 5 | 200, 6 requests, includes 5: true | Pass |
| D-02 | Read request 5 | Jenu | `GET /requests/5` | 200, version 1 | 200, version 1 | Pass |
| D-03 | Approve request 5 with version 1 | Jenu | `POST /requests/5/decisions`<br>`{"decision": "APPROVE", "expectedVersion": 1}` | 2xx, APPROVED, version 2 | 201, APPROVED, version 2 | Pass |
| D-04 | Send the same approval again | Jenu | `POST /requests/5/decisions`<br>`{"decision": "APPROVE", "expectedVersion": 1}` | 409 DECISION_CONFLICT | 409 DECISION_CONFLICT | Pass |
| D-05 | Request 5 has left the inbox | Anton | `GET /approvals/inbox` | 200, request 5 not listed | 200, includes 5: false | Pass |

### Two approvals

A request above 10,000 needs two different approvers.

| ID | Check | As | Request | Expected | Actual | Result |
|---|---|---|---|---|---|---|
| T-01 | Submit a request of 15,000 | Jenshi | `POST /requests`<br>`{"category": "ACCESS", "amount": 15000, "reason": "New server licence"}` | 201, requiredStages 2 | 201, requiredStages 2, id 8 | Pass |
| T-02 | First approval by Jenu | Jenu | `POST /requests/8/decisions`<br>`{"decision": "APPROVE", "expectedVersion": 1}` | 2xx, PENDING_STAGE_2, version 2 | 201, PENDING_STAGE_2, version 2 | Pass |
| T-03 | Jenu tries to approve stage 2 as well | Jenu | `POST /requests/8/decisions`<br>`{"decision": "APPROVE", "expectedVersion": 2}` | 403 SECOND_APPROVER_REQUIRED | 403 SECOND_APPROVER_REQUIRED | Pass |
| T-04 | Second approval by Anton | Anton | `POST /requests/8/decisions`<br>`{"decision": "APPROVE", "expectedVersion": 2}` | 2xx, APPROVED, version 3 | 201, APPROVED, version 3 | Pass |

### Reject

Rejecting needs a reason, and it ends the request.

| ID | Check | As | Request | Expected | Actual | Result |
|---|---|---|---|---|---|---|
| J-01 | Reject without a reason | Jenu | `POST /requests/9/decisions`<br>`{"decision": "REJECT", "expectedVersion": 1}` | 400 VALIDATION_FAILED | 400 VALIDATION_FAILED | Pass |
| J-02 | Reject with a reason | Jenu | `POST /requests/9/decisions`<br>`{"decision": "REJECT", "reason": "Too expensive", "expectedVersion": 1}` | 2xx, REJECTED | 201, REJECTED | Pass |
| J-03 | Requester sees the rejection reason | Jenshi | `GET /requests/9` | 200, REJECTED, reason "Too expensive" shown | 200, REJECTED, reason shown: true | Pass |
| J-04 | Approve after it was rejected | Anton | `POST /requests/9/decisions`<br>`{"decision": "APPROVE", "expectedVersion": 2}` | 409 DECISION_CONFLICT | 409 DECISION_CONFLICT | Pass |

### Version and conflicts

Decisions must name the current version. When two approvers act at the same moment, only one decision is saved.

| ID | Check | As | Request | Expected | Actual | Result |
|---|---|---|---|---|---|---|
| C-01 | Approve with expectedVersion 99 | Jenu | `POST /requests/10/decisions`<br>`{"decision": "APPROVE", "expectedVersion": 99}` | 409 DECISION_CONFLICT | 409 DECISION_CONFLICT | Pass |
| C-02 | Request is unchanged after the refused call | Jenu | `GET /requests/10` | 200, PENDING_STAGE_1, version 1 | 200, PENDING_STAGE_1, version 1 | Pass |
| C-03 | Read a request that does not exist | Jenu | `GET /requests/99999` | 404 NOT_FOUND | 404 NOT_FOUND | Pass |
| C-04 | Jenu approves and Anton rejects at the same moment | Jenu + Anton | `POST /requests/11/decisions (twice, in parallel)` | One succeeds, the other gets 409 DECISION_CONFLICT | Jenu 201, Anton 409 DECISION_CONFLICT | Pass |

### History and audit

The admin can read the history and audit log, filter and page through them, and cannot change the audit log.

| ID | Check | As | Request | Expected | Actual | Result |
|---|---|---|---|---|---|---|
| H-01 | History of the 15,000 request (8) | Jeneesha | `GET /requests/8/history` | 200, 3 events: submitted by Jenshi, approved by Jenu, approved by Anton | 200, 3 events by Jenshi, Jenu, Anton | Pass |
| H-02 | Admin reads the audit log | Jeneesha | `GET /audit` | 200, list of events with a total | 200, 17 events on page 1, total 17 | Pass |
| H-03 | Audit filtered to REJECTED | Jeneesha | `GET /audit?state=REJECTED` | 200, every event has newState REJECTED | 200, 2 events, all REJECTED: true | Pass |
| H-04 | Requests filtered to category ACCESS | Jeneesha | `GET /requests?category=ACCESS` | 200, every request is ACCESS | 200, 3 requests, all ACCESS: true | Pass |
| H-05 | Requests filtered to stage 1 | Jeneesha | `GET /requests?stage=1` | 200, every request is at stage 1 | 200, 10 requests, all stage 1: true | Pass |
| H-06 | Page size of 2 | Jeneesha | `GET /requests?page=1&pageSize=2` | 200, exactly 2 requests | 200, 2 requests, total 11 | Pass |
| H-07 | Filter by an impossible date | Jeneesha | `GET /audit?date=2026-02-30` | 400 VALIDATION_FAILED | 400 VALIDATION_FAILED | Pass |
| H-08 | POST on the audit log (try to change it) | Jeneesha | `POST /audit` | 404 (no such route) | 404 | Pass |
| H-09 | PUT on the audit log (try to change it) | Jeneesha | `PUT /audit` | 404 (no such route) | 404 | Pass |
| H-10 | PATCH on the audit log (try to change it) | Jeneesha | `PATCH /audit` | 404 (no such route) | 404 | Pass |
| H-11 | DELETE on the audit log (try to change it) | Jeneesha | `DELETE /audit` | 404 (no such route) | 404 | Pass |
| H-12 | No password data in audit events | Jeneesha | `GET /audit?pageSize=100` | No "password" anywhere in the response | 200, contains "password": false | Pass |

### Admin users

The admin can change other users' roles, but not their own.

| ID | Check | As | Request | Expected | Actual | Result |
|---|---|---|---|---|---|---|
| U-01 | List users | Jeneesha | `GET /users` | 200, 4 users: Jenshi, Jenu, Anton, Jeneesha | 200, Jenshi (REQUESTER), Jenu (APPROVER), Anton (APPROVER), Jeneesha (ADMIN) | Pass |
| U-02 | Change Jenu to REQUESTER | Jeneesha | `PATCH /users/2/role`<br>`{"role": "REQUESTER"}` | 200, role REQUESTER | 200, role REQUESTER | Pass |
| U-03 | Jenu (now a requester) opens the inbox with the same token | Jenu | `GET /approvals/inbox` | 403 (new role applies at once) | 403 ROLE_NOT_ALLOWED | Pass |
| U-04 | Change Jenu back to APPROVER | Jeneesha | `PATCH /users/2/role`<br>`{"role": "APPROVER"}` | 200, role APPROVER | 200, role APPROVER | Pass |
| U-05 | Admin changes their own role | Jeneesha | `PATCH /users/4/role`<br>`{"role": "REQUESTER"}` | 403 OWN_ROLE | 403 OWN_ROLE | Pass |
| U-06 | Unknown role name | Jeneesha | `PATCH /users/2/role`<br>`{"role": "BOSS"}` | 400 VALIDATION_FAILED | 400 VALIDATION_FAILED | Pass |
| U-07 | User that does not exist | Jeneesha | `PATCH /users/99999/role`<br>`{"role": "APPROVER"}` | 404 NOT_FOUND | 404 NOT_FOUND | Pass |

### Ownership

A requester cannot see another requester's requests. For this check Anton was made a requester for a moment, then set back to approver.

| ID | Check | As | Request | Expected | Actual | Result |
|---|---|---|---|---|---|---|
| O-01 | Another requester opens Jenshi's request 5 | Anton | `GET /requests/5` | 404 NOT_FOUND (hidden, not just refused) | 404 NOT_FOUND | Pass |
| O-02 | Another requester opens its history | Anton | `GET /requests/5/history` | 404 NOT_FOUND | 404 NOT_FOUND | Pass |

## Notes

- **Status codes.** A successful decision (`POST /requests/{id}/decisions`) returns **201**, not 200, because it is a POST that creates a decision. Errors always carry a stable `code`, such as `SELF_APPROVAL` or `DECISION_CONFLICT`, so the checks do not depend on the wording of messages.
- **Hidden, not refused.** Another requester's request gives **404**, not 403 (O-01, O-02), so a requester cannot even find out whether a request id exists.
- **Role changes apply at once.** After the admin made Jenu a requester, Jenu's existing token was refused at the inbox straight away (U-03). The role is read from the database on every call, not from the token.
- **Simultaneous decisions (C-04)** were sent as two parallel calls. Exactly one was saved. The automated suite tests the same rule more strictly, by holding a database lock until both calls are waiting (see [TEST_EVIDENCE.md](TEST_EVIDENCE.md)).
- **No defects were found.** During the first run one check, C-04, failed. The cause was the test itself: its setup request used the reason "Race test", which is only 9 characters, so the app correctly refused it. The reason was lengthened, V-12 was added to cover that rule, and the full run was repeated on a fresh database.

## How to repeat these tests

**Using the script.** The script prints each check with PASS or FAIL. It adds test requests to the database, so run `npm run db:reset` first and again afterwards if you want clean demo data:
```bash
npm run db:reset
npm run dev
node scripts/api-check.mjs                 # in a second terminal
```

**By hand in Swagger UI.** Open http://localhost:3000/docs. Run `POST /auth/login` as the user in the "As" column, copy the `token`, click **Authorize** and paste it. Then send the request and body from the table and compare the response with the "Expected" column. Before each decision, read the request first and send its current `version` as `expectedVersion`.
