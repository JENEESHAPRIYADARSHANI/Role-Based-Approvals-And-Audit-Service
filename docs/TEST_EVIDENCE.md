# Test evidence

Run with `npm test`. Latest result: **61 passed, 0 failed**, 27 December 2026, Node.js 22, PostgreSQL 16.

Test IDs match the names in `backend/test`. The tests call the real API over HTTP and then read the database directly.

## Mandatory acceptance criteria

"Actual" is the same as "Expected" wherever the result is Pass, because the test compares them.

| Criterion | Test | Preconditions | Action | Expected and actual result | Result |
|---|---|---|---|---|---|
| 1. No self-approval | A-01 | Request of 500 at stage 1 | Its requester sends APPROVE to the API | 403 `SELF_APPROVAL`; state, decisions and audit unchanged | Pass (1/1) |
| 1. No self-approval | A-02 | Requester submits, then an admin makes them an approver | They send APPROVE on that request | 403 `SELF_APPROVAL`; 0 decisions | Pass (1/1) |
| 1. No self-approval | A-03 | Request of 20,000 | Insert a self-approval, then a repeated approver, directly in SQL | Database refuses both | Pass (1/1) |
| 2. One or two approvers | W-01 | Requests of 9,999 and 10,000 | Approver 1 approves | `APPROVED` after one decision; 2 audit events | Pass (2/2) |
| 2. One or two approvers | W-02 | Request of 10,001 | Approver 1 approves, tries again, then approver 2 approves | Stage 2, then 403 `SECOND_APPROVER_REQUIRED`, then `APPROVED`; 3 audit events | Pass (1/1) |
| 3. Simultaneous decisions | C-01 | Requests of 10,000 and 10,001 with the row locked | Both approvers approve while both are waiting, then the lock is released | One 201 and one 409; exactly 1 decision and version 2 | Pass (2/2) |
| 3. Simultaneous decisions | C-02 | Request of 500, same method | One approves while the other rejects | Only the winner is saved | Pass (1/1) |
| 3. Simultaneous decisions | C-03 | Request of 10,001, same method | Approver 1 approves from two sessions | One 201 and one 409; still at stage 2 | Pass (1/1) |
| 4. Audit matches and is not editable | H-01 | Request of 10,001 | 3 successful and 3 refused actions | Exactly 3 events, with the correct actors and states | Pass (1/1) |
| 4. Audit matches and is not editable | H-02 | After H-01 | Count rows | Audit events = requests + decisions | Pass (1/1) |
| 4. Audit matches and is not editable | H-03 | Logged in as admin | POST, PUT, PATCH and DELETE on `/audit` and `/audit/1` | 404 for all | Pass (4/4) |
| 4. Audit matches and is not editable | H-04 | Audit rows exist | UPDATE, DELETE and TRUNCATE in SQL | Database refuses; rows identical | Pass (3/3) |
| 4. Audit matches and is not editable | C-04 | Audit insert is forced to fail | Approver approves, then tries again after the fault is removed | 500 and nothing saved; the retry succeeds | Pass (1/1) |
| 4. Audit matches and is not editable | C-05 | COMMIT is forced to fail | Approver approves | 500 and no audit event left behind | Pass (1/1) |

## Requirement to test mapping

| Brief | Requirement | Tests | Result |
|---|---|---|---|
| 2.1 | Submit with category, amount and reason; validation; reference; stage; assigned approver | W-01, W-05, U-03 | Pass (16/16) |
| 2.1, 3.02 | Threshold: 10,000 needs one approval, 10,001 needs two | U-01, W-01, W-02 | Pass (8/8) |
| 2.2 | Inbox shows only eligible requests | W-04 | Pass (1/1) |
| 2.2, 3.05 | Rejection needs a reason and ends the request | W-03, U-02 | Pass (6/6) |
| 2.2, 3.02 | No self-approval or repeated approver | A-01, A-02, A-03, W-02 | Pass (4/4) |
| 2.2, 3.05 | Atomic, competing decisions | C-01, C-02, C-03, C-04, C-05 | Pass (6/6) |
| 2.3, 3.04 | Append-only audit with no credentials | H-01, H-02, H-03, H-04, H-06 | Pass (10/10) |
| 2.4, 3.03 | Admin filters and rejection reason for the requester | W-06, H-05, W-03 | Pass (3/3) |
| 4 | Roles and ownership | A-04, A-05, A-06, A-07, A-08 | Pass (11/11) |

## How the race is made reproducible

The test locks the request row, sends both decisions, and waits until PostgreSQL reports that both are blocked. Then it releases the lock. The two decisions therefore always compete. `npm run demo:conflict` does the same against the running app.

## Do the tests catch mistakes?

Three rules were broken on purpose, then restored:

| Change | Tests that failed |
|---|---|
| Removed the self-approval check from the code | A-01, A-02 |
| Removed the version condition and the one-decision-per-stage constraint | C-01, C-02 |
| Saved the audit event outside the transaction | C-05 |

## Checked by hand

The website has no automated tests. Submitting, rejecting without a reason, two-stage approval, the conflict message, the admin state filter and the audit log were checked in Chromium.
