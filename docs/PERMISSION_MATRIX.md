# Permission matrix

What each role can and cannot do. Every rule is checked in the API, not only hidden in the website.

| Action | Requester | Approver | Admin |
|---|---|---|---|
| Submit a request | Yes | No | No |
| Read a request and its history | Own only | If they can decide it or have decided it | All |
| See the approval inbox | No | Yes | No |
| Approve or reject | No | Yes, but never their own and never twice on one request | No |
| Filter all requests | No | No | Yes |
| Read the audit log | No | No | Yes |
| Change or delete audit events | No | No | No |
| List users and change roles | No | No | Yes, except their own role |

A call that is not allowed gets `403`. Reading a request that is not yours gets `404`, so nobody can find out that it exists. A call without a login gets `401`.

Tested by A-01 to A-08 in `backend/test/authorization.spec.ts`.
