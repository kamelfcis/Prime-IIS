# PRIME IIS platform

Public website (templates A, B and C) and admin dashboard for PRIME IIS, in Arabic and English.

**Status: Phase 00, awaiting approval. There is no application code yet.**

Start with [the implementation plan](docs/IMPLEMENTATION_PLAN.md) and [the decisions that need an answer](docs/DECISIONS.md).

| Document | What it holds |
|---|---|
| [DISCOVERY](docs/DISCOVERY.md) | What is in the design folder, and what is missing |
| [IMPLEMENTATION_PLAN](docs/IMPLEMENTATION_PLAN.md) | Phases, inputs needed, risks |
| [ACCEPTANCE_CRITERIA](docs/ACCEPTANCE_CRITERIA.md) | Phase criteria and requirements traceability |
| [PROGRESS](docs/PROGRESS.md) | Current status and phase reports |
| [ARCHITECTURE](docs/ARCHITECTURE.md) | System design, hosting, deployment |
| [DATABASE_SCHEMA](docs/DATABASE_SCHEMA.md) | Tables and rules, with [draft SQL](docs/schema/schema-draft.sql) |
| [STORAGE_ARCHITECTURE](docs/STORAGE_ARCHITECTURE.md) | Cloudflare R2 |
| [TEMPLATE_ENGINE](docs/TEMPLATE_ENGINE.md) | Switching A, B and C |
| [DESIGN_SYSTEM](docs/DESIGN_SYSTEM.md) | Token mapping and components |
| [SECURITY](docs/SECURITY.md) | Sign-in, permissions, secrets |
| [DECISIONS](docs/DECISIONS.md) | Decisions made and open |
| [RESPONSIVE_REPORT](docs/RESPONSIVE_REPORT.md) | Measurements of the current designs |
| [KNOWN_ISSUES](docs/KNOWN_ISSUES.md) | Open issues |

Still to come, each in the phase that produces its content: API_DOCUMENTATION (04), TEST_REPORT (01), DEPLOYMENT and BACKUP_RECOVERY (11), ADMIN_GUIDE (12).

The original design files stay in the `PrimeIIS` folder and are never edited from this repository.
