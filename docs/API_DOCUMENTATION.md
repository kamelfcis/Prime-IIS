# API

All addresses start with `/v1`, and bodies are JSON, except uploads: they send the file itself with its own type, such as `image/jpeg`. The exact shapes are the Zod schemas in `packages/shared/src/accounts.ts` and `media.ts`; the API and the dashboard use the same ones.

## Every request

- The session travels in an `HttpOnly` cookie. Send requests with credentials.
- Every change (anything but `GET`) needs the header `X-Prime-Client` with any value, and an `Origin` from `WEB_ORIGINS` if it comes from a browser.
- Answers carry `X-Request-Id`, which also appears in the log.

## Errors

```json
{ "error": { "code": "validation_failed", "message": "…", "fields": { "email": "taken" }, "requestId": "…" } }
```

`fields` holds a reason code per field, not a text for users. `retryAfterSeconds` comes with `too_many_attempts`, and `uses` with a refused deletion. For files, `fields.file` is `empty`, `type`, `damaged`, `too_many_pixels` or `duplicate`.

The name of an uploaded file travels in the header `X-File-Name`, percent-encoded.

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
| `payload_too_large` | 413 | More than 100 KB, or 15 MB for a picture |
| `validation_failed` | 422 | Some fields are wrong |
| `too_many_attempts` | 429 | Wait and try again |
| `unavailable` | 503 | Something the server needs is missing, such as the browser for PDF files |
| `internal_error` | 500 | Details are only in the log |

## Routes

"Account" means anyone who is signed in, for their own account.

| Route | Access | Does |
|---|---|---|
| `GET /site?language=` | Public | Everything the website shows, in one language and in the active template. Published content only |
| `GET /site/preview?language=&token=` | Preview link | The same in the template of the link. 403 when it has expired |
| `GET /website` | `content.publish` | Active and previous template, history, unpublished changes, and whether visitors see the newest version |
| `POST /website/preview-links` | `content.publish` | `template`, and `draft: true` to include changes that are not published. A token for 30 minutes |
| `POST /website/activate` | `templates.activate` | `template`, and `current` as shown to the person. 409 if it changed in the meantime |
| `POST /website/restore` | `templates.activate` | `current`. Back to the template before |
| `POST /website/publish` | `content.publish` | Shows the edited content to visitors |
| `POST /inquiries` | Public | The form of the website. Answers with `reference`. 5 in 10 minutes per address |
| `GET /inquiries` | `inquiries.manage` | `q`, `status`, `page` |
| `GET /inquiries/:id` | `inquiries.manage` | With notes, history and quotations |
| `PATCH /inquiries/:id/status` | `inquiries.manage` | `status`, and `current` as shown to the person |
| `POST /inquiries/:id/notes` | `inquiries.manage` | `body` |
| `GET /quotations` | `quotations.manage` | `q`, `status`, `page` |
| `POST /quotations` | `quotations.manage` | A draft with the defaults, and with the customer of `inquiryId` |
| `GET /quotations/:id` | `quotations.manage` | One quotation with its history |
| `PUT /quotations/:id` | `quotations.manage` | Drafts only. Numbers as text, and `seenAt` |
| `DELETE /quotations/:id` | `quotations.manage` | Drafts only |
| `POST /quotations/:id/duplicate` | `quotations.manage` | A new draft with the same content |
| `POST /quotations/:id/preview` | `quotations.manage` | The paper as HTML, also for text that is not saved yet |
| `POST /quotations/:id/issue` | `quotations.manage` | Freezes it |
| `PATCH /quotations/:id/status` | `quotations.manage` | `status`, `current`, `note` |
| `POST /quotations/:id/pdf` | `quotations.manage` | A link for 5 minutes. 503 `unavailable` without `CHROMIUM_PATH` |
| `POST /quotations/:id/email/preview` | `quotations.manage` | Subject, HTML, name of the attachment and the standard text. `message` replaces that text |
| `POST /quotations/:id/email` | `quotations.manage` | `key`, `to`, `message`. The PDF is attached. The same `key` never sends twice. 503 without `RESEND_API_KEY` |
| `POST /inquiries/:id/reply/preview`, `/reply` | `inquiries.manage` | An answer by email. It also stays as a note |
| `GET /emails?type=&id=` | As for the entry | Emails of a quotation, request or profile request, and whether sending is set up |
| `POST /emails/:id/retry` | As for the entry | Tries a failed email again |
| `GET`, `POST /employees`, `GET`, `PUT`, `DELETE /employees/:id` | `employees.manage` | Employees and their cards |
| `POST /employees/:id/preview`, `/pdf` | `employees.manage` | The card as HTML, and the print file |
| `GET /cards/:slug` | Public | A digital card that is switched on |
| `GET`, `POST /profiles`, `GET`, `PUT`, `DELETE /profiles/:id` | `profiles.edit` | Versions of the company profile. Only drafts can change |
| `POST /profiles/:id/preview`, `/pdf` | `profiles.edit` | One page or all as HTML, and the PDF |
| `POST /profiles/:id/approve`, `/activate` | `profiles.approve` | Prints and freezes a version, or goes back to an earlier one |
| `POST /profile-requests` | Public | `email`, `language`, `company`, `contactName`. Limited like requests |
| `GET /profile-requests`, `/profile-requests/:id` | `profiles.approve` | `q`, `status`, `page` |
| `POST /profile-requests/:id/approve`, `/reject`, `/link` | `profiles.approve` | Decision, or a new link. `url` is null when the customer gets it by email |
| `POST /documents/open/:token` | Public, with the key | A link for 5 minutes. 404 after 14 days or 10 downloads |
| `GET /overview` | Account | Numbers for the first screen. Parts that the role may not see are `null` |
| `GET /content/:list` | See below | `q`, `status`, `page` (50 entries each) |
| `GET /content/:list/:id` | See below | One entry |
| `POST /content/:list` | See below | Adds a hidden entry at the end. 201 |
| `PUT /content/:list/:id` | See below | All fields, and `seenAt` |
| `PATCH /content/:list/:id/status` | See below | `status`: `published` or `draft` |
| `POST /content/:list/:id/move` | See below | `direction`: `up` or `down` |
| `DELETE /content/:list/:id` | See below | 409 with `fields.id: "in_use"` if products need it |
| `GET /content/sections` | `content.edit` | Shared texts and visibility |
| `PUT /content/sections/:id` | `content.edit` | `isVisible`, `texts` in both languages, `seenAt` |
| `GET /content/templates/:id` | `content.edit` | Texts, pictures and section order of one template |
| `PUT /content/templates/:id` | `content.edit` | The same, and `seenAt` |
| `GET`, `PUT /settings/company` | `settings.manage` | Company, contact details, logos, quotation defaults |
| `GET`, `PUT /settings/seo` | `settings.manage` | Title and description per language, and one picture |
| `POST /auth/login` | Public | Email and password. Sets the cookie |
| `POST /auth/logout` | Account | Ends the session |
| `GET /auth/me` | Account | The user, role and permissions |
| `PATCH /auth/me` | Account | `language`, `sidebar` |
| `POST /auth/password` | Account | `currentPassword`, `newPassword`. Ends all other sessions |
| `GET /users` | `users.manage` | All users |
| `POST /users` | `users.manage` | `name`, `email`, `role`. Answers with the temporary password, once |
| `PATCH /users/:id` | `users.manage` | `name`, `role`, `status` |
| `POST /users/:id/password` | `users.manage` | New temporary password. Ends that user's sessions |
| `GET /media` | `media.manage` | Pictures, newest first. `page`, `pageSize` (100 at most), `q`, `folder` |
| `POST /media?folder=` | `media.manage` | The body is the file. 201, or 200 with `reused: true` if the same picture exists |
| `GET /media/:id` | `media.manage` | One picture and where it is used |
| `PATCH /media/:id` | `media.manage` | `altAr`, `altEn` |
| `PUT /media/:id/file` | `media.manage` | The body is the new file. The id stays |
| `DELETE /media/:id` | `media.manage` | 409 with `uses` if it is in use |
| `POST /documents/:id/link` | Depends on the document | A download link for a private file, valid for 5 minutes |
| `GET /audit` | `audit.read` | Newest first. `limit` (100 at most), `action`, and `before` with the `next` value of the last answer |

`:list` is `services`, `categories`, `brands` or `products` for `content.edit`, and `social` for `settings.manage`.

`seenAt` is the `updatedAt` that the person opened. If the entry has changed since then, the answer is 409 `conflict` and nothing is saved.

Reason codes of the content forms: `required`, `too_long`, `too_many`, `invalid_url`, `invalid_phone`, `invalid_number`, `permission_needed`, `name_taken`, `missing` (a picture, category or brand that no longer exists).

Outside `/v1`: `GET /health` (the process runs) and `GET /ready` (the database and the storage answer).
