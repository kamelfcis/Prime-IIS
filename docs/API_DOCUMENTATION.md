# API

All addresses start with `/v1`, and all bodies are JSON. The exact shapes are the Zod schemas in `packages/shared/src/accounts.ts`; the API and the dashboard use the same ones.

## Every request

- The session travels in an `HttpOnly` cookie. Send requests with credentials.
- Every change (anything but `GET`) needs the header `X-Prime-Client` with any value, and an `Origin` from `WEB_ORIGINS` if it comes from a browser.
- Answers carry `X-Request-Id`, which also appears in the log.

## Errors

```json
{ "error": { "code": "validation_failed", "message": "…", "fields": { "email": "taken" }, "requestId": "…" } }
```

`fields` holds a reason code per field, not a text for users. `retryAfterSeconds` comes with `too_many_attempts`.

| Code | Status | Meaning |
|---|---|---|
| `bad_request` | 400 | The body cannot be read |
| `unauthenticated` | 401 | No session, or it ended |
| `invalid_credentials` | 401 | Wrong email or password |
| `forbidden` | 403 | The role does not allow this |
| `password_change_required` | 403 | A temporary password must be replaced first |
| `origin_not_allowed` | 403 | Another website, or the header is missing |
| `not_found` | 404 | |
| `conflict` | 409 | Not possible in the current state |
| `payload_too_large` | 413 | More than 100 KB |
| `validation_failed` | 422 | Some fields are wrong |
| `too_many_attempts` | 429 | Wait and try again |
| `internal_error` | 500 | Details are only in the log |

## Routes

"Account" means anyone who is signed in, for their own account.

| Route | Access | Does |
|---|---|---|
| `POST /auth/login` | Public | Email and password. Sets the cookie |
| `POST /auth/logout` | Account | Ends the session |
| `GET /auth/me` | Account | The user, role and permissions |
| `PATCH /auth/me` | Account | `language`, `sidebar` |
| `POST /auth/password` | Account | `currentPassword`, `newPassword`. Ends all other sessions |
| `GET /users` | `users.manage` | All users |
| `POST /users` | `users.manage` | `name`, `email`, `role`. Answers with the temporary password, once |
| `PATCH /users/:id` | `users.manage` | `name`, `role`, `status` |
| `POST /users/:id/password` | `users.manage` | New temporary password. Ends that user's sessions |
| `GET /audit` | `audit.read` | Newest first. `limit` (100 at most), `action`, and `before` with the `next` value of the last answer |

Outside `/v1`: `GET /health` (the process runs) and `GET /ready` (the database answers).
