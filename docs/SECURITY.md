# Security

## Secrets

- No secret goes into the repository, the frontend, the dashboard, documents or chat.
- Local: `.env`, ignored by Git. CI: GitHub secrets. Server: one protected file.
- Any password or key that was sent in a chat or email counts as exposed and must be changed.
- CI scans every push for secrets, and GitHub push protection should be on.

## Sign-in

- Argon2id password hashes, 12 characters at least, common passwords refused.
- Random session id in a `__Host-` cookie: `HttpOnly`, `Secure`, `SameSite=Strict`. Only its hash is stored. Nothing sensitive goes into localStorage.
- Sessions end after 12 idle hours, or 7 days. Changing a password or disabling a user ends that user's sessions.
- Limit: 5 failures per account and 20 per address in 15 minutes. The message is the same whether or not the account exists.
- First owner: a command on the server asks for the email and password. There is no default account.

## Requests from other sites

The API accepts only the exact website address, checks the `Origin` header on every change, and needs a custom header that a plain form cannot send. Together with `SameSite=Strict` this covers CSRF.

## Roles (proposed, see M7)

| | Owner | Manager | Sales | Editor |
|---|---|---|---|---|
| Users and roles | ✓ | | | |
| Company settings, SEO | ✓ | ✓ | | |
| Activate template | ✓ | ✓ | | |
| Publish content | ✓ | ✓ | | ✓ |
| Services, products, brands, pictures | ✓ | ✓ | | ✓ |
| Requests | ✓ | ✓ | ✓ | |
| Approve profile requests | ✓ | ✓ | | |
| Create and send quotations | ✓ | ✓ | ✓ | |
| Employees and cards | ✓ | ✓ | | |
| Audit log | ✓ | ✓ | | |

The API checks a permission on every route. A test lists all routes and fails if one has no declared permission.

## Public forms

Turnstile, a hidden field, limits per address, length limits, and plain-text storage. The profile form always gives the same answer and never sends the document by itself.

## Headers and content

Strict Content Security Policy, HSTS, `nosniff`, and no framing except our own preview. All text is escaped by React; no raw HTML is accepted from the dashboard.

## Server

- Change the administrator password and turn on automatic updates.
- Limit remote desktop to known addresses or a private tunnel. It should not be open to the internet.
- The API runs under its own account without administrator rights.
- Keep the repository private before a deployment runner is installed.
