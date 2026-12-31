# PRIME IIS platform

Public website (templates A, B and C) and admin dashboard for PRIME IIS, in Arabic and English.

**Status: Phase 10 finished, Phase 11 (launch) running.** The website with its three templates, all content in the dashboard, requests, quotations, business cards, company profile and emails. Emails leave once Resend is connected (Phase 13).

## Run it

You need Node.js 24 (or 22.12 and later).

```
npm install --global pnpm@12.31.0
pnpm install
cp .env.example .env
pnpm db setup
pnpm owner create --email you@example.com --name "Your Name"
pnpm dev
```

- Website: <http://localhost:5173>
- Dashboard: <http://localhost:5173/admin>
- Component gallery: <http://localhost:5173/gallery/ar>
- API: <http://localhost:4000/health>

Without pictures, the website shows plain surfaces in their place. Import the approved ones from the folder with the original designs: `pnpm media import --source <folder> --apply`.

The owner command asks for a password of at least 12 characters, which you use to sign in to the dashboard. There is no default account. The servers read `.env` when they start, so restart them after you change it.

| Command         | Does                                                                       |
| --------------- | -------------------------------------------------------------------------- |
| `pnpm check`    | Every check that CI runs, except browser tests                             |
| `pnpm test:e2e` | Browser tests. The first time, run `pnpm exec playwright install chromium` |
| `pnpm db`       | Lists the database commands                                                |
| `pnpm owner`    | Creates the first owner, or gives an owner a new password                  |
| `pnpm media`    | Imports the approved logos and pictures, and removes unused files          |
| `pnpm tokens`   | Rebuilds the design tokens                                                 |
| `pnpm format`   | Formats the code                                                           |

## Documents

| Document                                             | What it holds                                     |
| ---------------------------------------------------- | ------------------------------------------------- |
| [DISCOVERY](docs/DISCOVERY.md)                       | What is in the design folder, and what is missing |
| [IMPLEMENTATION_PLAN](docs/IMPLEMENTATION_PLAN.md)   | Phases, inputs needed, risks                      |
| [ACCEPTANCE_CRITERIA](docs/ACCEPTANCE_CRITERIA.md)   | Phase criteria and requirements traceability      |
| [PROGRESS](docs/PROGRESS.md)                         | Current status and phase reports                  |
| [ARCHITECTURE](docs/ARCHITECTURE.md)                 | System design, hosting, deployment                |
| [DATABASE_SCHEMA](docs/DATABASE_SCHEMA.md)           | Tables and rules, commands and transfer           |
| [DEPLOYMENT](docs/DEPLOYMENT.md)                     | Domain, server, new versions and going back       |
| [BACKUP_RECOVERY](docs/BACKUP_RECOVERY.md)           | Copies of the data and how to restore them        |
| [STORAGE_ARCHITECTURE](docs/STORAGE_ARCHITECTURE.md) | Cloudflare R2                                     |
| [TEMPLATE_ENGINE](docs/TEMPLATE_ENGINE.md)           | Switching A, B and C                              |
| [DESIGN_SYSTEM](docs/DESIGN_SYSTEM.md)               | Token mapping and components                      |
| [API_DOCUMENTATION](docs/API_DOCUMENTATION.md)       | Routes, access and errors                         |
| [SECURITY](docs/SECURITY.md)                         | Sign-in, permissions, secrets                     |
| [DECISIONS](docs/DECISIONS.md)                       | Decisions made and open                           |
| [RESPONSIVE_REPORT](docs/RESPONSIVE_REPORT.md)       | Measurements of the current designs               |
| [TEST_REPORT](docs/TEST_REPORT.md)                   | Tests and results                                 |
| [KNOWN_ISSUES](docs/KNOWN_ISSUES.md)                 | Open issues                                       |

Still to come in Phase 12: ADMIN_GUIDE.

The original design files stay in the `PrimeIIS` folder and are never edited from this repository.
