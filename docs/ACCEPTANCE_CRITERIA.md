# Acceptance criteria and traceability

Statuses: NOT STARTED, IN PROGRESS, PASSED, FAILED, BLOCKED, AWAITING APPROVAL.

## Part 1. Phase criteria

Taken from section 16 of the specification.

### Phase 00: Discovery and Architecture

| ID | Criterion | Status | Evidence |
|---|---|---|---|
| P00-01 | Existing assets are inventoried. | PASSED | [DISCOVERY](DISCOVERY.md) |
| P00-02 | All three template references are identified. | PASSED | [DISCOVERY](DISCOVERY.md), website templates |
| P00-03 | Dashboard functionality is inventoried. | PASSED | [DISCOVERY](DISCOVERY.md), dashboard |
| P00-04 | Missing requirements are documented. | PASSED | [DISCOVERY](DISCOVERY.md), M1 to M10 |
| P00-05 | Architecture is documented. | PASSED | [ARCHITECTURE](ARCHITECTURE.md) and linked documents |
| P00-06 | No original files are modified. | PASSED | Files were only read; dates and sizes in Website, Design-Tokens and Dashboard are unchanged |

### Phase 01: Project Foundation

| ID | Criterion | Status | Evidence |
|---|---|---|---|
| P01-01 | Frontend runs. | PASSED | E2E and [TEST_REPORT](TEST_REPORT.md) |
| P01-02 | Backend runs. | PASSED | [TEST_REPORT](TEST_REPORT.md) |
| P01-03 | Health endpoint works. | PASSED | `apps/api/test/app.test.ts` |
| P01-04 | Type checking passes. | PASSED | `pnpm typecheck` |
| P01-05 | Linting passes. | PASSED | `pnpm lint`, no warnings allowed |
| P01-06 | Production builds pass. | PASSED | `pnpm build` |

### Phase 02: Design System and Responsive Shell

| ID | Criterion | Status | Evidence |
|---|---|---|---|
| P02-01 | Approved tokens are used. | PASSED | Checksum test in `build-tokens.test.mjs` |
| P02-02 | Sidebar works on desktop, tablet and mobile. | PASSED | `tests/e2e/dashboard.spec.ts` |
| P02-03 | RTL and LTR work. | PASSED | `website.spec.ts`, `dashboard.spec.ts` |
| P02-04 | Components pass responsive checks. | PASSED | `responsive.spec.ts`, `components.spec.ts` |
| P02-05 | Visual references are preserved. | PASSED | [Pictures](evidence/phase-02), sizes and colours from the approved files |

### Phase 03: SQLite, Drizzle and Turso

| ID | Criterion | Status | Evidence |
|---|---|---|---|
| P03-01 | Local database initializes. | PASSED | `pnpm db setup`, `local.test.ts` |
| P03-02 | Migrations pass. | PASSED | Local and Turso |
| P03-03 | CRUD persistence works. | PASSED | `rules.ts`, local and Turso |
| P03-04 | Referential integrity is enforced. | PASSED | `rules.ts`, local and Turso |
| P03-05 | Turso connectivity is verified when credentials are available. | PASSED | Turso workflow on pull request 3, 15 tests |
| P03-06 | No secrets are committed. | PASSED | `pnpm secrets` in CI |

### Phase 04: Authentication and Security

| ID | Criterion | Status | Evidence |
|---|---|---|---|
| P04-01 | Authentication tests pass. | PASSED | `accounts.test.ts`, `accounts.spec.ts` |
| P04-02 | Authorization tests pass. | PASSED | `accounts.test.ts`: every route with every role |
| P04-03 | Unauthorized requests are rejected. | PASSED | `accounts.test.ts`: every closed route without a session; `accounts.spec.ts` |
| P04-04 | Secure credential handling is verified. | PASSED | `accounts.test.ts`, `owner.test.ts`, `password.test.ts` |

### Phase 05: Cloudflare R2 Media Infrastructure

| ID | Criterion | Status | Evidence |
|---|---|---|---|
| P05-01 | Real R2 upload works when credentials are available. | PASSED | `r2.cloud.ts` against the real buckets, R2 workflow on pull request 8 |
| P05-02 | Database media references are correct. | PASSED | `media.test.ts` |
| P05-03 | Public images load correctly. | PASSED | `r2.cloud.ts` opens a picture at its real public address; `media.test.ts`, `media.spec.ts` |
| P05-04 | Private documents remain protected. | PASSED | `r2.cloud.ts`: the plain address and an expired link are refused; `media.test.ts` |
| P05-05 | Media replacement works. | PASSED | `media.test.ts`, `media.spec.ts` |
| P05-06 | Unsafe deletion is prevented. | PASSED | `media.test.ts`, `media.test.tsx` |
| P05-07 | Original files remain unchanged. | PASSED | Checksums of all 66 originals before and after; `media.test.ts` |

### Phase 06: Website Templates A, B and C

| ID | Criterion | Status | Evidence |
|---|---|---|---|
| P06-01 | All three templates render correctly. | PASSED | `templates.spec.ts`, `visual.spec.ts` |
| P06-02 | All three use the same content. | PASSED | `site.test.ts` compares the content; `templates.spec.ts` compares the pages |
| P06-03 | Visual comparisons pass. | PASSED | Section positions and pictures compared with the approved designs at 1440 px in both languages, see [TEST_REPORT](TEST_REPORT.md) |
| P06-04 | Responsive tests pass. | PASSED | `responsive.spec.ts`, 11 widths, both languages |
| P06-05 | No duplicated business data. | PASSED | Templates hold only their own headlines and introductions. Services, categories, brands and contact details exist once |

### Phase 07: Dynamic Template Management

| ID | Criterion | Status | Evidence |
|---|---|---|---|
| P07-01 | A, B and C can be previewed. | PASSED | `switching.spec.ts`, `website.test.tsx` |
| P07-02 | Template activation persists. | PASSED | `site.test.ts` (new start, new build), `switching.spec.ts` (new page load) |
| P07-03 | Public website updates without redeployment. | PASSED | `switching.spec.ts`, with local storage. On Cloudflare in Phase 11 |
| P07-04 | Content remains unchanged. | PASSED | `site.test.ts` and `switching.spec.ts` compare the content before and after A, B, C, A |
| P07-05 | Switching tests pass. | PASSED | `switching.spec.ts`, `site.test.ts` |

### Phase 08: Dashboard Content Management

| ID | Criterion | Status | Evidence |
|---|---|---|---|
| P08-01 | All CRUD operations work. | PASSED | `content.test.ts`: every list and every action; `content.test.tsx` |
| P08-02 | Published changes appear on all templates. | PASSED | `content.spec.ts` publishes a service and finds it in A, B and C |
| P08-03 | Data persists. | PASSED | `content.test.ts`; `content.spec.ts` reads the result without the dashboard |
| P08-04 | Media selection works. | PASSED | `content.spec.ts` uploads a picture and chooses it; `content.test.ts` refuses missing and private files |
| P08-05 | Responsive and localization tests pass. | PASSED | `responsive.spec.ts`, ten new views, 11 widths, both languages |

### Phase 09: Business Operations and Automation

| ID | Criterion | Status | Evidence |
|---|---|---|---|
| P09-01 | All approved business workflows work end to end. | PASSED | `sales.spec.ts`, `print.spec.ts`, `emails.test.ts`. Real delivery of emails is separate, see P09-06 |
| P09-02 | PDF outputs match approved branding. | PASSED | All pages of the card and of both profiles compared with the approved PDFs, `print.spec.ts` |
| P09-03 | Arabic PDF rendering works. | PASSED | `quotations.test.ts`, `sales.spec.ts` |
| P09-04 | Quotation totals are accurate. | PASSED | `money.test.ts`, cases checked by hand. The rounding rule waits for the accountant (D-13) |
| P09-05 | QR codes resolve correctly. | PASSED | `employees.test.ts` reads the printed code, `print.spec.ts` opens the page as a visitor |
| P09-06 | Email integration is verified or explicitly blocked by missing credentials. | BLOCKED | Built and tested against a stand-in. Real sending needs the Resend key and the verified domain: Phase 13 |

### Phase 10: Comprehensive QA

| ID | Criterion | Status | Evidence |
|---|---|---|---|
| P10-01 | All mandatory automated tests pass. | IN PROGRESS | All tests pass in Chromium on this machine. The run in GitHub Actions, with Windows, Firefox and WebKit, is waiting for GitHub |
| P10-02 | No unresolved critical or high-severity defects. | PASSED | No defect of this severity is open. K-02 (public repository) is a decision of the owner and ends before the server is connected |
| P10-03 | No broken critical workflows. | PASSED | All 22 journeys except real email delivery (E2E-18, Phase 13) |
| P10-04 | Responsive evidence is available. | PASSED | [RESPONSIVE_REPORT](RESPONSIVE_REPORT.md) and its pictures |
| P10-05 | Known limitations are documented. | PASSED | [KNOWN_ISSUES](KNOWN_ISSUES.md) |

### Phase 11: Production Deployment

| ID | Criterion | Status | Evidence |
|---|---|---|---|
| P11-01 | Website works on the approved production domain. | NOT STARTED |  |
| P11-02 | Dashboard works in production. | NOT STARTED |  |
| P11-03 | Production API works. | NOT STARTED |  |
| P11-04 | Turso connectivity works. | NOT STARTED |  |
| P11-05 | R2 media delivery works. | NOT STARTED |  |
| P11-06 | Private document access is protected. | NOT STARTED |  |
| P11-07 | Template switching works in production. | NOT STARTED |  |
| P11-08 | Critical business workflows pass production smoke tests. | NOT STARTED |  |
| P11-09 | Deployment and rollback procedures are documented. | NOT STARTED |  |

### Phase 12: Final Delivery

| ID | Criterion | Status | Evidence |
|---|---|---|---|
| P12-01 | All mandatory requirements are traceable to implementation. | NOT STARTED |  |
| P12-02 | All mandatory acceptance criteria pass. | NOT STARTED |  |
| P12-03 | Original assets remain preserved. | NOT STARTED |  |
| P12-04 | Production URLs are verified. | NOT STARTED |  |
| P12-05 | Admin can manage the website without developer assistance for approved routine operations. | NOT STARTED |  |
| P12-06 | Remaining limitations are explicitly disclosed. | NOT STARTED |  |

## Part 2. Requirements traceability

File paths under `modules/` are in `apps/api/src`, and `templates/`, `features/` and `layouts/` in `apps/web/src`. They are planned locations until the phase is done. All are NOT STARTED unless noted.

| ID | Spec | Requirement | Phase | Files | Accepted when | Tests | Status | Evidence | Waiting for |
|---|---|---|---|---|---|---|---|---|---|
| STK-01 | §3 | Specified stack: React, Vite, TypeScript, Tailwind, shadcn/ui, Express, Drizzle, libSQL | 01 | `package.json` | Every named library is used; none replaced without approval | Build | PASSED |  | D-02 |
| STK-02 | §4 | Monorepo, original design folders unchanged | 01 | `pnpm-workspace.yaml` | Checksums of originals unchanged | Checksum script | PASSED |  |  |
| DB-01 | §5 | Local database created by migrations from any working directory | 03 | `packages/database` | Works from three different folders | database.int | PASSED |  |  |
| DB-02 | §5 | Normalised tables for all listed entities | 03 | `packages/database/schema` | Schema review and constraint tests | schema.int | PASSED |  |  |
| DB-03 | §5 | Turso in production through environment variables | 03 | `packages/database/client` | Same tests pass on a Turso test database | cloud.turso | PASSED |  | Turso test database |
| DB-04 | §5 | Exact money storage | 03, 09 | `packages/shared/money` | No floating point in totals | `money.test.ts`, `quotations.test.ts` | PASSED |  | D-13 |
| DB-05 | §5 | Documented import of approved local data | 03 | `scripts/transfer` | Trial run and real run on a test database | transfer.int | PASSED |  |  |
| R2-01 | §6 | Pictures in R2, never Base64 or application folder | 05 | `modules/media` | No binary data in the database | `media.test.ts`, `r2.test.ts`, `r2.cloud.ts` | PASSED |  |  |
| R2-02 | §6 | Upload one or many, drag and drop, progress, preview | 05 | `admin/media` | Works by mouse, keyboard and phone | `media.spec.ts`, `media.test.tsx` | PASSED |  |  |
| R2-03 | §6 | Search, filter, picker, copy address, alt text | 05 | `admin/media` | Each works in both languages | `media.spec.ts`, `media.test.tsx` | PASSED |  |  |
| R2-04 | §6 | Check type, content and size | 05 | `modules/media/pictures` | Renamed and damaged files are refused | `pictures.test.ts`, `media.test.ts` | PASSED |  |  |
| R2-05 | §6 | Picture sizes and thumbnails | 05 | `modules/media/pictures` | Never enlarged; location data removed | `pictures.test.ts` | PASSED |  |  |
| R2-06 | §6 | Used pictures cannot be deleted; replacement updates every use | 05 | `modules/media/uses` | 409 with a list of uses | `media.test.ts` | PASSED |  |  |
| R2-07 | §6 | Private files need permission or an expiring link | 05 | `modules/media/routes` | Direct address refused; expired link refused | `media.test.ts`, `r2.cloud.ts` | PASSED |  |  |
| R2-08 | §6 | Repeatable migration of approved files with a report | 05 | `src/import-assets` | Second run uploads nothing | `media.test.ts` | PASSED |  |  |
| TPL-01 | §7 | All three templates in one application on the same content | 06 | `templates/a, b, c` | Same facts in all three | `site.test.ts`, `templates.spec.ts` | PASSED |  |  |
| TPL-02 | §7 | Central registry with safe fallback | 06 | `templates/registry` | Unknown id shows A and logs an error | `routes.test.tsx`, `site.test.ts` | PASSED |  |  |
| TPL-03 | §7 | Existing addresses stay valid; SEO data stays correct | 07 | `modules/site` | Address list and metadata equal before and after | `switching.spec.ts` | PASSED |  |  |
| TPL-04 | §7 | Preview without publishing, at three widths, both languages | 07 | `admin/website` | Public site unchanged; link expires | `switching.spec.ts`, `site.test.ts` | PASSED |  |  |
| TPL-05 | §7 | Activate with confirmation, no deployment | 07 | `modules/site` | Public site changes within a minute | `switching.spec.ts`, `site-server.test.ts` | PASSED |  |  |
| TPL-06 | §7 | Restore, history, audit | 07 | `modules/site` | Previous template returns; rows written | `switching.spec.ts`, `site.test.ts` | PASSED |  |  |
| TPL-07 | §7 | No permission, no activation | 07 | `modules/site` | 403 | `site.test.ts`, `accounts.test.ts` | PASSED |  |  |
| TPL-08 | §7 | A, B, C, A without losing content; survives restart | 07 | `modules/site` | Content checksum equal | `switching.spec.ts`, `site.test.ts` | PASSED |  |  |
| DS-01 | §8 | Central tokens from the approved files | 02 | `packages/design-system` | Generated file matches tokens.json | tokens.unit | PASSED |  |  |
| DS-02 | §8 | All listed components in RTL and LTR | 02 | `packages/design-system` | Gallery screenshots in both | gallery.visual | PASSED |  |  |
| RSP-01 | §9 | 11 widths, both languages | 02, 06, 08, 10 | `tests/responsive` | No sideways scroll, clipping or overlap | `responsive.spec.ts` | PASSED |  |  |
| RSP-02 | §9 | Mobile menu and reduced motion on the website | 02 | `layouts/public` | Works by keyboard; animation stops when asked | nav.e2e | PASSED |  |  |
| RSP-03 | §9 | Sidebar: expanded, collapsed, remembered, tooltips | 02 | `layouts/dashboard` | State kept after reload | sidebar.e2e | PASSED |  |  |
| RSP-04 | §9 | Mobile drawer: backdrop, close, Escape, focus, scroll lock | 02 | `layouts/dashboard` | Every item tested in RTL and LTR | sidebar.e2e | PASSED |  |  |
| RSP-05 | §9 | Tables, dialogs, filters and uploads usable on phones | 02, 08, 09 | `design-system` | Main tasks completed at 375 px | `phone.spec.ts` | PASSED |  |  |
| SEC-01 | §10 | Sign-in, sign-out, expiry, hashing, rate limit | 04 | `modules/auth` | See SECURITY | `accounts.test.ts` | PASSED |  |  |
| SEC-02 | §10 | Permission check on every API route | 04 | `http/routes` | Test fails for an undeclared route | `accounts.test.ts` | PASSED |  | M7 |
| SEC-03 | §10 | Secure cookies across website and API; CSRF protection | 04 | `modules/auth` | Foreign origin refused; nothing in localStorage | `accounts.test.ts`, `app.test.ts`, `accounts.spec.ts` | PASSED |  |  |
| SEC-04 | §10 | First owner by command, no default password | 04 | `src/owner.ts` | Refuses weak passwords and a second first owner | `owner.test.ts` | PASSED |  |  |
| SEC-05 | §11 | Audit of sign-in, content, media, templates, quotations, approvals, users | 04 to 09 | `modules/audit` | Each action writes one entry | `audit.test.ts` | PASSED |  |  |
| CMS-01 | §11 | Overview from real queries | 08 | `modules/content` | Numbers equal seeded data | `content.test.ts` | PASSED |  |  |
| CMS-02 | §11 | Company text, sections, order, visibility, header, footer, drafts | 08 | `modules/content` | Draft invisible until published | `content.test.ts`, `content.spec.ts` | PASSED |  | M3 |
| CMS-03 | §11 | Services: full management, publish, order, search | 08 | `modules/content` | Appears on A, B and C | `content.test.ts`, `content.spec.ts` | PASSED |  |  |
| CMS-04 | §11 | Categories, brands, products, specifications | 08 | `modules/content` | No partnership or stock claims | `content.test.ts`. Products stay hidden on the website | PASSED |  | D-09 |
| CMS-05 | §11 | Settings, social links, SEO defaults; no secrets shown | 08 | `modules/content` | No key in any response | `content.test.ts` | PASSED |  | M1 |
| OPS-01 | §11 | Inquiries: list, status, notes, reply, history | 09 | `modules/inquiries` | Public form to closed request | `quotations.test.ts`, `emails.test.ts`, `sales.spec.ts` | PASSED |  |  |
| OPS-02 | §11 | Profile requests: pending, approve, reject, deliver | 09 | `modules/profile-requests` | No access before approval | `profiles.test.ts`, `print.spec.ts` | PASSED |  |  |
| OPS-03 | §11 | Profile content, versions, preview, PDF, active version | 09 | `modules/profiles` | 16 pages in both languages match the approved PDF | `profiles.test.ts`, `print.spec.ts` | PASSED |  | M1 |
| OPS-04 | §11 | Quotations: create, edit draft, duplicate, items, discount, tax, terms | 09 | `modules/quotations` | Totals equal hand-checked cases | `money.test.ts`, `quotations.test.ts` | PASSED |  | D-13 |
| OPS-05 | §11 | Issued quotations are frozen | 09 | `modules/quotations` | Later price change has no effect | `quotations.test.ts` | PASSED |  |  |
| OPS-06 | §11 | Quotation PDF, email, status history | 09 | `modules/quotations` | Arabic is correct and selectable | `quotations.test.ts`, `emails.test.ts`, `sales.spec.ts` | PASSED |  |  |
| OPS-07 | §11 | Employees, photos, digital cards, QR, print PDF | 09 | `modules/employees` | QR opens the right page; 96 x 61 mm with bleed | `employees.test.ts`, `print.spec.ts` | PASSED |  | M4, D-12 |
| UX-01 | §12 | Loading, empty, error, success, confirm, pages in every module | 08, 09 | `features/dashboard` | Checklist per screen | `quality.spec.ts` | PASSED |  |  |
| UX-02 | §12 | No fake buttons, browser-only data or silent failures | 10 | `all` | Every button tested or removed | `quality.spec.ts` presses every kind of button | PASSED |  |  |
| EML-01 | §13 | Branded Arabic and English emails with preview | 09 | `modules/email` | Screenshots of each | `emails.test.ts`, `print.spec.ts` | PASSED |  |  |
| EML-02 | §13 | Delivery log, safe retry, no duplicates | 09 | `modules/email` | Same key never sends twice | `emails.test.ts`, `sales.test.tsx` | PASSED |  |  |
| EML-03 | §13 | No real customer emails in tests | 09 | `modules/email` | Test mode refuses unknown addresses | `emails.test.ts` | PASSED |  |  |
| EML-04 | §13 | MX, SPF, DKIM, DMARC documented and verified | 11 | `docs/DEPLOYMENT` | Domain verified in Resend | manual | NOT STARTED |  | M10, D-14 |
| SEO-01 | §14 | Titles, descriptions, canonical, Open Graph, sitemap, robots, structured data | 06, 08 | `modules/publishing` | Present in HTML without JavaScript | `render.test.tsx`, `content.spec.ts` | PASSED |  |  |
| SEO-02 | §14 | Language addresses and hreflang | 06 | `modules/publishing` | Each page links to the other language | `routes.test.tsx` | PASSED |  | D-10 |
| PRF-01 | §14 | Lighthouse mobile: speed 90, accessibility 95, practices 95, SEO 95 | 10 | `apps/web` | Median of five runs per template and language | `scripts/speed.mjs`, local copy. Again on the real address in Phase 11 | PASSED |  |  |
| TST-01 | §15 | Unit, API, cloud, end-to-end and visual tests; stand-ins labelled | 01 to 10 | `tests` | 22 listed journeys automated | 21 of 22 journeys. E2E-18 needs the Resend key | IN PROGRESS |  | Test keys |
| OPR-01 | §16 | Launch: Pages, VPS, Turso, R2, Resend, domain | 11 | `docs/DEPLOYMENT` | Smoke test on the live address | smoke.e2e | NOT STARTED |  | D-05, M10 |
| OPR-02 | §16 | Monitoring, backup, rollback | 11 | `docs/BACKUP_RECOVERY` | A real restore and a real rollback | manual | NOT STARTED |  |  |
| DOC-01 | §18 | All listed documents kept current | 00 to 12 | `docs` | Reviewed at every gate | review | IN PROGRESS | [docs](../README.md) |  |

## Part 3. End-to-end journeys

| ID | Journey | Phase | Status |
|---|---|---|---|
| E2E-01 | Admin login. | 04 | PASSED |
| E2E-02 | Create a service. | 08 | PASSED |
| E2E-03 | Upload a service image. | 05 | PASSED |
| E2E-04 | Publish the service. | 08 | PASSED |
| E2E-05 | Verify it appears on the public website. | 08 | PASSED |
| E2E-06 | Preview Template B. | 07 | PASSED |
| E2E-07 | Verify public website remains on Template A. | 07 | PASSED |
| E2E-08 | Activate Template B. | 07 | PASSED |
| E2E-09 | Verify published service remains visible. | 07 | PASSED |
| E2E-10 | Activate Template C. | 07 | PASSED |
| E2E-11 | Restore Template A. | 07 | PASSED |
| E2E-12 | Switch between Arabic and English. | 06 | PASSED |
| E2E-13 | Submit a customer inquiry. | 09 | PASSED |
| E2E-14 | Submit a company profile request. | 09 | PASSED |
| E2E-15 | Approve the profile request. | 09 | PASSED |
| E2E-16 | Create a quotation. | 09 | PASSED |
| E2E-17 | Generate quotation PDF. | 09 | PASSED |
| E2E-18 | Test authorized email delivery. | 09 | BLOCKED, needs the Resend key (Phase 13) |
| E2E-19 | Create a digital business card. | 09 | PASSED |
| E2E-20 | Verify its QR code destination. | 09 | PASSED |
| E2E-21 | Verify mobile dashboard navigation. | 02 | PASSED |
| E2E-22 | Verify unauthorized operations are rejected. | 04 | PASSED |
