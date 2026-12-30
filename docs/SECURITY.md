# Security

## Secrets

- No secret goes into the repository, the frontend, the dashboard, documents or chat.
- Local: `.env`, ignored by Git. CI: GitHub secrets. Server: one protected file.
- Any password or key that was sent in a chat or email counts as exposed and must be changed.
- Logs and commands never show the values of a failed database query, because Drizzle would list password hashes and customer data.
- CI scans every push for secrets, and GitHub push protection should be on.

## Sign-in

- Argon2id password hashes (64 MB, 3 rounds), 12 characters at least, common and personal words refused.
- Random session id in a `__Host-` cookie: `HttpOnly`, `Secure`, `SameSite=Strict`. Only its hash is stored. Nothing sensitive goes into localStorage.
- Sessions end after 12 idle hours, or 7 days. Changing a password ends every other session, and disabling a user ends all of them. Rights are read again on every request, so a change works at once.
- Limit: 5 failures per account and 20 per address in 15 minutes. The attempt is counted before the password is checked, so many requests at once cannot pass together. The answer and its duration are the same whether or not the account exists.
- First owner: a command on the server asks for the password. There is no default account.
- New users get a random temporary password. It is shown once and must be replaced at the first sign-in.
- The audit log records sign-ins, failed sign-ins of existing accounts, password changes and every change to users, in the same transaction as the change.

```
node dist/owner.js create --email name@example.com --name "Full Name"
node dist/owner.js reset --email name@example.com
```

During development the command is `pnpm owner create …`. The password is typed when asked, never as part of the command.

## Requests from other sites

The API accepts only the exact website address, checks the `Origin` header on every change, and needs the `X-Prime-Client` header, which a plain form cannot send. Together with `SameSite=Strict` this covers CSRF.

## Preview links

A preview link carries the template, its end and a signature made with `HASH_SECRET`. It opens published content only, never drafts or customer data, and cannot be extended. The page tells browsers not to pass its address on to other websites. Only the dashboard's own address may show website pages in a frame.

## Roles (used as proposed, see M7)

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

Every route is declared with who may use it; the code does not compile without. A test calls every closed route without a session and with every role. The dashboard hides what a role cannot use, but the protection is in the API.

## Public forms

Turnstile, a hidden field, limits per address, length limits, and plain-text storage. The profile form always gives the same answer and never sends the document by itself.

## Headers and content

Strict Content Security Policy, HSTS, `nosniff`, and no framing except our own preview. All text is escaped by React; no raw HTML is accepted from the dashboard.

## Server

- Change the administrator password and turn on automatic updates.
- Limit remote desktop to known addresses or a private tunnel. It should not be open to the internet.
- The API runs under its own account without administrator rights.
- Keep the repository private before a deployment runner is installed.

## Emails and private links

- `RESEND_API_KEY` belongs in the server's own file or in GitHub Secrets, never in a chat, the code or the dashboard.
- Outside production, only the addresses in `EMAIL_ALLOWED` get emails.
- Texts of customers cannot add HTML to an email, or lines to its header.
- Of a link to a document, only the hash is stored. It ends after 14 days or 10 downloads, a newer link ends the older one, and search engines are told to leave the page out.
- The log of emails holds codes instead of answers from the provider.

Before the first real email, the domain needs these DNS records. Resend shows the exact values (Phase 13):

| Record | For |
|---|---|
| SPF (TXT) and MX on the sending subdomain | Shows that Resend may send for the domain, and receives bounces |
| DKIM (TXT) | Signs every email |
| DMARC (TXT on `_dmarc`) | Starts with `p=none` to collect reports, and becomes stricter when they are clean |
