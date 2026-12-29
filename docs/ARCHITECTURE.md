# Architecture

## Overview

```mermaid
flowchart LR
  V[Visitor] --> P[Cloudflare Pages: website and dashboard files]
  A[Admin] --> P
  P -->|reads rendered pages| S[(R2: site)]
  A -->|HTTPS, session cookie| T[Cloudflare Tunnel]
  V -->|forms| T
  T --> X[Express API on the VPS]
  X --> D[(Turso libSQL)]
  X --> R1[(R2: public media)]
  X --> R2[(R2: private documents)]
  X -->|publishes pages| S
  X --> E[Resend]
  V -->|pictures| C[assets.primeiis.com] --> R1
```

| Address | Serves |
|---|---|
| `www.primeiis.com` | Website, and the dashboard under `/admin` |
| `api.primeiis.com` | Express API |
| `assets.primeiis.com` | Public media from R2 |
| `staging.primeiis.com`, `api-staging.primeiis.com` | Test copy with its own database and buckets |

The website and API share one registrable domain, so the session cookie is same-site. The default `*.pages.dev` address is a different site, so sign-in will not work there. Staging uses its own subdomain for this reason.

## Repository

```
apps/web            React, Vite: templates, dashboard
apps/api            Express: routes, services, jobs
packages/shared     Zod schemas, money, permissions, types
packages/database   Drizzle schema, migrations, seeds
packages/design-system  Tokens and components
tests/              End-to-end, visual, responsive
docs/  scripts/  .github/
```

pnpm workspaces. Node.js 24, or 22.12 and later. Exact versions are pinned in `package.json` and the lockfile. `packages/database` and `packages/design-system` are added in Phases 03 and 02.

This repository is the `Production` directory of the specification. On your computer, clone it as `PrimeIIS\Production`.

## Rendering and SEO

There is a conflict in the requirements: search engines need finished HTML, but templates must switch without a new build. Pages built at deploy time would keep showing the old template.

**Chosen approach: render on publish.**

1. Publishing content or activating a template makes the API render every public page, in both languages, with the active template.
2. The files go to the `site` bucket under a new version folder.
3. When all files are there, one small pointer file changes to the new version.
4. A Pages Function reads the pointer and returns the matching HTML. React then takes over in the browser.

Results: finished HTML for search engines, no rebuild, no half-updated site, and the website stays readable if the VPS is down (forms and the dashboard would not work). The pointer is cached for 30 seconds at most, so a change is visible within about a minute.

A new frontend deployment also triggers a render, because file names change. The previous build's files are kept until the new render is live.

## API

- REST under `/v1`. Public routes: published content, inquiry, profile request, digital card, document link. All others need a session.
- Every request is validated with Zod schemas from `packages/shared`, which the forms use too.
- Errors: `{ error: { code, message, fields?, requestId } }`. Stack traces are only logged.
- Lists: `page`, `pageSize` (100 at most), `q`, `sort`, and filters.
- Logs are JSON (Pino) with a request id. Passwords, cookies, tokens and message bodies are redacted.
- `/health` reports that the process runs. `/ready` checks the database and storage.

## Background jobs

One Node process runs jobs from database tables: email queue, PDF creation, page rendering, clean-up. A job is claimed in one atomic update, so a restart does not lose it or run it twice.

## PDFs

Quotations, profiles and cards are printed from HTML by headless Chromium. It shapes Arabic correctly and keeps text as text, unlike the prototype, which puts one picture on each page. Only one PDF is created at a time, to limit memory. Colours are RGB; the print shop converts them.

## Hosting on the VPS

The account name suggests Windows Server. This must be confirmed (D-05), but the design works on Windows and Linux.

- The API runs as a **Windows service**, restarts by itself, and listens on `127.0.0.1` only.
- **Cloudflare Tunnel** (`cloudflared`, also a service) connects it to `api.primeiis.com`. No web port is opened, HTTPS is handled by Cloudflare, and the server address stays hidden.
- Secrets sit in one environment file outside the application folder, readable only by the service account.
- Each release has its own folder. Rollback points the service to the previous folder.

**Deployment:** a GitHub Actions runner installed on the VPS pulls each approved release. Nobody has to share the server password, and no remote desktop session is needed.

> A self-hosted runner must never serve a public repository: a stranger's pull request could run code on the server. The repository has to be private before this is set up.

## Testing real services

The development workspace can reach GitHub but not Turso or Resend. Tests against real services therefore run in GitHub Actions, with test credentials stored as repository secrets. Until they exist, those criteria are marked BLOCKED, and tests with stand-ins are labelled as such.

## Costs at launch

| Service | Plan | Limit that matters |
|---|---|---|
| Cloudflare Pages and Functions | Free | 100,000 Function requests a day |
| Cloudflare R2 | Free tier | 10 GB, 1 million writes and 10 million reads a month |
| Turso | Free | 5 GB, 10 million rows written a month, **1 day** of point-in-time restore |
| Resend | Free | 3,000 emails a month, 100 a day |
| VPS | Existing | |

Because Turso Free only goes back one day, we also need our own daily export. Limits were checked in December 2026.
