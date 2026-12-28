# Audit event sample

The history of one request for 12,000 units, after the first of its two approvals. It is a real response from `GET /requests/{id}/history`.

```json
[
  {
    "id": 6,
    "requestId": 5,
    "reference": "REQ-000005",
    "actorId": 1,
    "actorName": "Ruwan Requester",
    "actorRole": "REQUESTER",
    "action": "SUBMITTED",
    "previousState": null,
    "newState": "PENDING_STAGE_1",
    "timestamp": "2026-12-27T13:51:17.702Z"
  },
  {
    "id": 7,
    "requestId": 5,
    "reference": "REQ-000005",
    "actorId": 2,
    "actorName": "Anura Approver",
    "actorRole": "APPROVER",
    "action": "APPROVED",
    "previousState": "PENDING_STAGE_1",
    "newState": "PENDING_STAGE_2",
    "timestamp": "2026-12-27T13:51:17.731Z"
  }
]
```

| Field | Meaning |
|---|---|
| `id` | Number of the event |
| `requestId`, `reference` | Which request changed |
| `actorId`, `actorName`, `actorRole` | Who did it, and their role at that moment |
| `action` | `SUBMITTED`, `APPROVED` or `REJECTED` |
| `previousState`, `newState` | The state before and after. `previousState` is empty only when a request is first submitted |
| `timestamp` | When it happened, in UTC |

Failed or refused actions do not create an event. Events cannot be changed or deleted, and they never contain passwords.
