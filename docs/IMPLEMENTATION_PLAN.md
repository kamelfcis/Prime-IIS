# Implementation plan

Phases run in the order of the specification. Each one ends with a report, a commit and a wait for approval. The full criteria are in [ACCEPTANCE_CRITERIA](ACCEPTANCE_CRITERIA.md).

| Phase | Result | Needed from you | Main risk |
|---|---|---|---|
| **00** Discovery | These documents | Approval, D-01 | |
| **01** Foundation | Empty web and API that run, checks on every push | Private repository, Claude's GitHub App with write access | New major versions of TypeScript and ESLint may not suit every plugin; pin versions that work together |
| **02** Design system | Tokens, components, website and dashboard frames in Arabic and English | Approval of the mobile menu, collapsed sidebar and wide-screen layout | Token name clash |
| **03** Database | Schema, migrations, seeds | Turso test database | Foreign keys on Turso |
| **04** Sign-in | Users, roles, sessions, audit | Roles approved (M7) | |
| **05** Media | Uploads, library, migration script | Approval to create the buckets, and an R2 key | |
| **06** Templates | A, B and C on shared content | D-04, D-07, D-08, D-10 | Mobile speed of B |
| **07** Template switching | Preview, activate, restore | | Pointer and database disagree; a repair job covers it |
| **08** Content | All website content editable | Approved texts, privacy policy (M3, M6) | |
| **09** Operations | Requests, profiles, quotations, cards, email | D-12, D-13, employees, Resend test key | Arabic PDF; tested early in this phase |
| **10** Quality | Full test, speed, accessibility and security report | Someone from the client to try the main tasks | |
| **11** Launch | Live system | Server details, domain access, production keys | Existing mail records on the domain |
| **12** Delivery | Guides and handover | Final acceptance | |
| **13** Quotations by email, live | Asked for by the owner on 2026-12-30: one step sends the quotation from the company's domain through Resend, with the PDF attached and a branded text that fills in customer, number, date and total. The code and its tests are part of Phase 09. This phase verifies the domain and sends for real | Resend key, access to the domain's DNS | Emails that land in spam |

## How a phase is checked

1. Types, linting, tests and build must pass in GitHub Actions.
2. Every criterion gets PASSED, FAILED or BLOCKED, with a link to its evidence.
3. BLOCKED is used only when something from outside is missing. A phase with a blocked mandatory criterion is not called complete. You can still approve starting the next one, and the blocked item stays open.
4. Pages are compared with the approved pictures at 1440 px. The limit is 2% different pixels, with a person looking at every difference. New mobile layouts become references after you approve them.
5. Responsive tests run at all 11 widths in both languages.

## Git

- `main` holds approved phases only. Work happens on `phase-XX-name` and arrives through a pull request.
- After approval the phase is merged and tagged `phase-XX`.
- The very first commit goes straight to `main`, because an empty repository has nothing to branch from.

## Order inside the riskier phases

- **06:** shared snapshot, then A, then C, then B. B needs the most work on speed.
- **09:** PDF proof in Arabic first, then quotations, profiles, cards, and email last.
- **11:** staging first, a full trial on it, then production. The domain moves last.
