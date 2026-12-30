# Progress

| Phase | Status |
|---|---|
| 00 Discovery and architecture | PASSED, approved 2026-12-29 |
| 01 Project foundation | PASSED, approved 2026-12-29 |
| 02 Design system and responsive shell | PASSED, approved 2026-12-29, with its three new designs |
| 03 Database | PASSED, approved 2026-12-29 |
| 04 Sign-in and security | PASSED, approved 2026-12-30, with its new screens |
| 05 Picture storage and library | PASSED, approved 2026-12-30. The real R2 test passed with Phase 08 |
| 06 Website templates A, B and C | PASSED, approved 2026-12-30, with its differences from the designs |
| 07 Switching templates | PASSED, approved 2026-12-30, with its new screen. The storage is tested on real R2, the Pages function follows in Phase 11 |
| 08 Content management | PASSED, approved 2026-12-30, with its new screens |
| 09 Business operations | Part 1 (requests, quotations) approved 2026-12-30. Part 2 (cards, company profile, emails) approved 2026-12-30, with its new screens. Real sending is BLOCKED until Phase 13 |
| 10 Quality | Checks and fixes are done, and **wait for approval**. The run in Firefox, WebKit and Windows is still open |
| 11 to 13 | NOT STARTED |

## Phase 10

**Summary.** The whole system was checked: every screen, button, address and change, speed, rights, strange input and 11 widths. One serious fault and five smaller ones were found and fixed. See [TEST_REPORT](TEST_REPORT.md).

**Built:** content policy for every page, early fonts, a smaller first script, tests for screens, buttons, phones, strange input and the log, a script that measures the speed, and the journeys in Firefox and WebKit.

**Files changed in the original design folder:** none. **New designs:** none.

**Decisions:** D-125 to D-127 in [DECISIONS](DECISIONS.md).

**Security:** see the review in [SECURITY](SECURITY.md).

**Open:** the run in GitHub Actions, and real delivery of emails (Phase 13).

**Next:** Phase 11, the launch.

## Phase 09, part 2

**Summary.** The team makes business cards and the company profile in the dashboard, decides who gets the profile, and sends quotations by email with the PDF attached. No email leaves until Resend is connected.

**Built**

| Part | What works |
|---|---|
| Business cards | One entry per employee, print file with 3 mm bleed, and a digital card behind the QR code with "Save contact" |
| Company profile | Versions in Arabic and English. Texts, pictures, order and hidden pages, with the page beside the form. Approving prints the PDF and freezes the version |
| Requests for the profile | From the website to the dashboard. A person approves or rejects. The link is private and ends after 14 days or 10 downloads |
| Emails | Quotation with its PDF, answer to a request, link to the profile, notes to the team. Seen before sending, tried again after a failure, never sent twice |

**Files changed in the original design folder:** none.

**New designs, waiting for approval:** the screens for cards, company profile and profile requests, the email window, the emails themselves, the digital card, and the page behind a private link.

**Decisions:** D-115 to D-124 in [DECISIONS](DECISIONS.md).

**Tests:** see [TEST_REPORT](TEST_REPORT.md).

**Responsive check:** seven new views fit all 11 widths in both languages. axe has no findings at 390 and 1440 px.

**Blocked:** real delivery of emails (P09-06, E2E-18). It needs the Resend key and the verified domain, and is planned as Phase 13.

**Needed from the client:** job titles, phones, emails and English names of the employees, and the company's phone, email and address.

**Next:** Phase 10.

## Phase 09, part 1

**Built**

| Part | What works |
|---|---|
| Form on the website | Requests go to the dashboard and get a number. If the server is down, the visitor gets a ready WhatsApp message, so no request is lost |
| Requests | List, search, status, internal notes, history, and a quotation with one click |
| Quotations | Draft with items, discount, tax and terms, with the paper beside the form. Issuing freezes it. Copies, status with history |
| PDF | Real Arabic text in the approved design, several pages if needed, stored in the private storage |

**Rules used until the accountant answers (D-13):** each line is rounded to two decimals, half up. The discount applies to the sum, and the tax to what is left. One tax rate per quotation. Numbers look like PIIS-2026-001, start again each year, and a deleted draft leaves a gap.

**Decisions:** D-108 to D-114 in [DECISIONS](DECISIONS.md).

## Phase 08 report

**Summary.** Everything the website shows can be edited in the dashboard, in both languages. An edit is saved first, can be looked at in a preview, and reaches visitors with "Publish changes".

**Built**

| Part | What works |
|---|---|
| Overview | Numbers from the database, recent activity and shortcuts. Each role sees only its own part |
| Services, categories, products, brands, social links | Add, edit, show or hide, order, search, delete. Pictures come from the library |
| Pages and text | Shared texts, visibility of sections, texts, pictures and section order of each template, with a live preview beside the form on wide screens |
| About the company | Overview, mission and vision for the company profile of Phase 09 |
| Privacy | A page of its own with a link in the footer. It appears when the client's text exists in both languages |
| Settings | Company and contact details, logos, defaults for quotations, search engines |
| Search engines | `sitemap.xml`, `robots.txt`, Open Graph with a picture, and structured data about the company |
| Safety | Nobody overwrites a newer version unseen, unsaved text is not lost without a question, every change is in the audit log |

**Files changed in the original design folder:** none.

**New or different from the approved designs, waiting for approval**

- The overview shows recent activity where the prototype shows requests. Requests follow in Phase 09.
- "Products" has a second tab for single products, and "Pages and text" has tabs instead of one long form.
- On phones, the form of an entry opens in a window.
- The privacy page and its link in the footer.

**Decisions:** D-97 to D-107 in [DECISIONS](DECISIONS.md).

**Tests:** see [TEST_REPORT](TEST_REPORT.md).

**Responsive check:** ten new views fit all 11 widths in both languages. axe has no findings at 390 and 1440 px.

**Acceptance criteria:** all 5 passed, see [ACCEPTANCE_CRITERIA](ACCEPTANCE_CRITERIA.md).

**Blockers for Phase 09:** none for building it. Real emails need the Resend key and the domain, and the quotation needs the accountant's answers (D-13).

**Next:** Phase 09, requests, quotations, business cards, company profile and emails.

## Phase 07 report

**Summary.** The website template changes from the dashboard, without a new build. Visitors get finished pages from storage, which search engines can read and which stay online if the server is down.

**Built**

| Part | What works |
|---|---|
| Dashboard, Website templates | Three templates with picture, description and status. Preview, activation with confirmation, going back, history |
| Preview | Phone, tablet and desktop in both languages, before anything changes. A link for others, valid for 30 minutes |
| Publishing | One publication with the whole content. The dashboard shows when edits are not published yet |
| Finished pages | Drawn by the API for both languages, stored in a new folder, then switched on with one small file |
| Repair | At every start, and every 30 seconds after a problem, the website is brought in line with the database |
| Cloudflare | A Pages Function that serves the finished pages, with a real 404 |

**Files changed in the original design folder:** none.

**New design, waiting for approval:** the website templates screen and its preview window.

**Decisions:** D-86 to D-96 in [DECISIONS](DECISIONS.md).

**Tests:** see [TEST_REPORT](TEST_REPORT.md).

**Responsive check:** the new screen and the preview window fit all 11 widths in both languages. axe has no findings at 390 and 1440 px.

**Acceptance criteria:** all 5 passed with local storage, see [ACCEPTANCE_CRITERIA](ACCEPTANCE_CRITERIA.md).

**Cloudflare:** the bucket `primeiis-site` exists. The Pages project follows in Phase 11, so the function has only run in tests.

**Blockers for Phase 08:** none.

**Next:** Phase 08, editing all content from the dashboard.

## Phase 06 report

**Summary.** The three approved homepages run as one application, in Arabic and English. All three read the same content from the database. Visitors see A, the active template.

**Built**

| Part | What works |
|---|---|
| Content | One checked answer with company, services, categories, brands, links, texts, SEO and pictures: `GET /v1/site` |
| Templates | A, B and C as separate downloads of 5 to 9 KB, behind one registry with a safe fallback |
| B | The motor closes and opens once, then follows the slider. Five parts to choose |
| C | A turning motor drawing that follows the drive frequency, an equipment finder, the service table |
| Forms | Quotation and company profile are checked and prepared as a WhatsApp message (D-81) |
| Preview | `/ar?template=b` for signed-in people with the right to activate |
| Search engines | Title, description, canonical address and hreflang per language. `noindex` stays until launch |

**Files changed in the original design folder:** none.

**Differences from the approved designs, waiting for approval:** D-77 to D-81 in [DECISIONS](DECISIONS.md), and the phone layouts: B's five numbers stand below the motor, and C's service table becomes a list.

**Tests:** see [TEST_REPORT](TEST_REPORT.md).

**Responsive check:** all three templates fit all 11 widths in both languages. axe has no findings at 390 and 1440 px.

**Acceptance criteria:** all 5 passed, see [ACCEPTANCE_CRITERIA](ACCEPTANCE_CRITERIA.md).

**Blockers for Phase 07:** none for building it. The rendered pages need a third bucket, `primeiis-site`, and the R2 key for the real test.

**Next:** Phase 07, switching templates from the dashboard.

## Phase 05 report

**Summary.** The dashboard has a picture library. Uploads are checked, converted to WebP in several sizes, and stored in Cloudflare R2, or on the computer during development. Private documents have a place of their own.

**Built**

| Part | What works |
|---|---|
| Storage | One interface for R2 and for local files. Buckets `primeiis-public` and `primeiis-private` exist |
| API | Upload, search, describe, replace, delete, uses, private download links |
| Dashboard | Library with several files at once, drag and drop, progress, details, and a picker for the content forms of Phase 08 |
| `pnpm media import` | 66 approved files, repeatable. Tried with the owner's originals: 66 uploaded locally, second run 0 |
| `pnpm media clean` | Lists or removes files that nothing uses |

**Files changed in the original design folder:** none. They were read, and their checksums are the same afterwards.

**New designs, waiting for approval:** the picture library and the picture details.

**Decisions:** D-73 to D-76 in [DECISIONS](DECISIONS.md).

**Tests:** see [TEST_REPORT](TEST_REPORT.md).

**Responsive check:** both new screens pass at all 11 widths in both languages, without axe findings.

**Acceptance criteria:** all 7 passed. The three that needed real R2 passed on pull request 8, see [ACCEPTANCE_CRITERIA](ACCEPTANCE_CRITERIA.md). The approved files go to R2 with the production database in Phase 11.

**Blockers for Phase 06:** none. The templates can be built with local files.

**Next:** Phase 06, the three website templates.

## Phase 04 report

**Summary.** The dashboard is closed. Only people with an account get in, each sees what the role allows, and the API checks every request itself.

**Built**

| Part | What works |
|---|---|
| API | Sign-in, sign-out, sessions, password change, attempt limits, users, roles, audit log |
| `pnpm owner` | Creates the first owner, or gives an owner a new password |
| Dashboard | Sign-in page, first password, own account, users, audit log, menu by role |
| Database | One new migration: `must_change_password` |

**Files changed in the original design folder:** none.

**New designs, waiting for approval:** the sign-in page, users, audit log and account screens. The prototype had none of them.

**Decisions:** D-67 to D-72 in [DECISIONS](DECISIONS.md).

**Tests:** see [TEST_REPORT](TEST_REPORT.md).

**Responsive check:** the four new screens pass at all 11 widths in both languages, without axe findings.

**Acceptance criteria:** all 4 passed, see [ACCEPTANCE_CRITERIA](ACCEPTANCE_CRITERIA.md).

**Security.** No second factor yet (K-18). The API may go online only behind HTTPS, in Phase 11.

**Blockers for Phase 05:** approval to create the R2 buckets, and an R2 key as a secret for the real test. Without the key, only that test is blocked.

**Next:** Phase 05, picture storage and library.

## Phase 03 report

**Summary.** The database exists, locally and on Turso. It protects its own data: broken references, values outside the lists and changes to issued quotations are refused by the database itself.

**Built**

| Part | What works |
|---|---|
| `packages/database` | 34 tables, two migrations, base data, sample data, content transfer, `pnpm db` commands |
| `packages/shared` | Value lists, permissions and roles used by both database and API |
| API | Opens the database at start, stops with a clear reason if it cannot, and reports it in `/ready` |
| Turso workflow | Creates the test database and runs the rules on it |

**Files changed in the original design folder:** none.

**Decisions:** D-60 to D-66 in [DECISIONS](DECISIONS.md).

**Tests:** 123 unit, component and API tests, 15 tests on real Turso and 60 browser tests passed. Details in [TEST_REPORT](TEST_REPORT.md).

**Responsive check:** no visual change in this phase. The Phase 02 tests passed again.

**Acceptance criteria:** all 6 passed, see [ACCEPTANCE_CRITERIA](ACCEPTANCE_CRITERIA.md).

**Security.** The Turso account token is a GitHub secret that only one step can read. See K-14 for replacing it. There is still no sign-in, so nothing may go online.

**Blockers for Phase 04:** none. The role table in [SECURITY](SECURITY.md) is used as proposed (M7).

**Next:** Phase 04, sign-in and permissions.

## Phase 02 report

**Summary.** The approved tokens, fonts and logo now drive the product. The website has its header, mobile menu and footer. The dashboard has its full menu for every screen size, in Arabic and English. The page content itself comes later.

**Built**

| Part | What works |
|---|---|
| `packages/design-system` | Tokens built from the approved files, fonts served with the site, and the components listed in [DESIGN_SYSTEM](DESIGN_SYSTEM.md) |
| Website frame | Header in light and dark, mobile menu, footer, language switch, skip link |
| Dashboard shell | Sidebar open and collapsed, tablet icons, phone drawer, 15 screens in the menu, remembered choices |
| Rules | Linting refuses colours outside the tokens and left/right positioning |

**Needs your approval:** three designs that did not exist before. Pictures are in [evidence/phase-02](evidence/phase-02).

1. Mobile menu of the website (D-51)
2. Collapsed sidebar, tablet and phone menu of the dashboard (D-52)
3. Layout above 1536 px (D-11)

**Left out on purpose:** the dashboard search bar (D-53), the privacy policy link (no text yet, M6), and the phone, email and address in the footer (M1).

**Files changed in the original design folder:** none.

**Decisions:** D-50 to D-56 in [DECISIONS](DECISIONS.md).

**Tests:** 89 unit, component and API tests, and 60 browser tests passed. Details in [TEST_REPORT](TEST_REPORT.md) and [RESPONSIVE_REPORT](RESPONSIVE_REPORT.md).

**Acceptance criteria:** all 5 passed, see [ACCEPTANCE_CRITERIA](ACCEPTANCE_CRITERIA.md).

**Security.** No change: there is still no sign-in, so nothing may go online.

**Blockers for Phase 03:** none for the local database. The Turso check needs a test database.

**Next:** Phase 03, database.

## Phase 01 report

**Summary.** The repository now holds a React website shell, an Express API, a shared package, automated tests and checks on every pull request. The pages are plain placeholders: the approved design enters in Phase 02.

**Built**

| Part | What works |
|---|---|
| `apps/api` | `/health` and `/ready`, checked settings, one error format, request ids, security headers, access for the approved website only, private logs, clean stop |
| `apps/web` | `/ar` and `/en` with the right direction, language switch, page-not-found and error pages, `/admin` loaded separately and connected to the API |
| `packages/shared` | Languages and API formats used by both sides |
| Tooling | pnpm workspace, strict TypeScript, ESLint with accessibility rules, Prettier, Vitest, Supertest, Playwright with axe, secret scan |
| CI | Checks on Linux and Windows, browser tests on Linux |

**Files changed in the original design folder:** none. The approved favicon was copied into the website.

**Decisions:** D-40 to D-45 in [DECISIONS](DECISIONS.md).

**Tests:** 36 unit and API tests and 7 browser tests passed. Details in [TEST_REPORT](TEST_REPORT.md).

**Responsive check:** the three placeholder pages have no sideways scrolling and no axe findings at 320 px. The full 11 widths start in Phase 02, when there is a layout to test.

**Acceptance criteria:** all 6 passed, see [ACCEPTANCE_CRITERIA](ACCEPTANCE_CRITERIA.md).

**Security.** No sign-in exists yet, so the API must not be put online. The repository is public by the owner's choice.

**Blockers for Phase 02:** none.

**Next:** Phase 02, design system and responsive layouts. The mobile menu, collapsed sidebar and wide-screen layout will be shown for approval.
