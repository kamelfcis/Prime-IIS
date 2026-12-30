# Decisions

## Open: need an answer

"Before" is the phase that cannot start without it. On 2026-12-29 the owner approved following the recommendations. Rows marked **must answer** still need facts.

| ID | Question | Recommendation | Before |
|---|---|---|---|
| D-02 | Cloudflare Pages, or Workers static assets? Cloudflare now recommends Workers for new projects; Pages still works | Stay with Pages as specified. The code will avoid Pages-only features, so moving later is small | 01 |
| D-03 | Render pages on publish, stored in R2 (see ARCHITECTURE) | Yes | 01 |
| D-04 | Separate headline and first-screen text for each template | Yes. The approved designs already differ | 06 |
| D-05 | Server operating system, memory and disk, and what else runs on it | **Must answer.** At least 2 GB of free memory is needed for PDF creation | 11 |
| D-06 | Cloudflare Tunnel for the API instead of open web ports | Yes | 11 |
| D-08 | Inner pages for services, categories and brands? | Start with the homepage, contact, privacy and digital cards. Add others once designed | 06 |
| D-09 | Individual products, or categories only? | Build the table and screen, keep it hidden on the website until there is real data | 08 |
| D-10 | Main language and addresses | Arabic first: `/ar/…` and `/en/…`; `/` goes to `/ar/` | 06 |
| D-11 | Width above 1536 px | Grow the container to 1600 px and scale headlines slightly; full-width pictures continue to the edge | 02 |
| D-12 | QR on business cards: Linktree, or each employee's own page? | Employee page, with a switch back to Linktree. Printed cards cannot be changed, so decide before printing | 09 |
| D-14 | Who hosts the mailboxes | Zoho Mail, unless mailboxes already exist | 11 |
| D-15 | Dashboard address | `www.primeiis.com/admin` | 02 |

| D-13 | Quotation rounding, payment terms, conditions, number format | **Must answer**, by the client's accountant | 09 |
| D-30 | Is any equipment sold at the reduced 5% VAT rate? PwC's tax summary lists 5% for machinery and equipment used to establish production lines. If so, one quotation can mix rates, and the rate must sit on each item | Ask the accountant. Moving the rate to the item is easy before Phase 09 and hard after | 09 |

## Answered by the owner, 2026-12-29

| ID | Answer |
|---|---|
| D-01 | The repository stays public for now and becomes private later. **Until then, no deployment runner is installed on the server**, and nothing about the server is written here |
| D-07 | Full name: Prime Intelligent Industrial **Systems** |
| D-13 (part) | Egyptian VAT, 14% by default, editable in settings and on each quotation |
| M10 (part) | The `primeiis.com` domain is under our control. Existing website and mail records still need checking in Phase 11 |
| D-02 to D-15 | Recommendations accepted, except facts still marked "must answer" |

## Made in Phase 00

| ID | Decision | Reason |
|---|---|---|
| D-20 | The repository root is the `Production` directory | One product, one repository. Original design files stay outside it |
| D-21 | One web application for the website and dashboard, loaded separately | Shared components, and visitors never download dashboard code |
| D-22 | Three buckets instead of one | Private files cannot be exposed by a public setting |
| D-23 | PDFs through headless Chromium | Correct Arabic, real text. The libraries that draw PDFs directly do not shape Arabic by themselves |
| D-24 | Money as whole numbers, calculated with BigInt | The specification forbids floating point |
| D-25 | Jobs in the database, no extra queue service | One server and low volume |
| D-26 | Stable `drizzle-orm` 0.45 | 1.0 is still a release candidate |
| D-27 | Refuse SVG uploads | They can carry scripts |
| D-28 | Deployment through a runner on the server | No password is shared |

## Made in Phase 01

| ID | Decision | Reason |
|---|---|---|
| D-40 | TypeScript 6.0, not 7.1 | The linting tools support versions below 6.1 only |
| D-41 | pnpm workspaces without Turborepo | Three packages build in under a second |
| D-42 | A new package release must be public for 3 days before it can be installed | Protects against hijacked releases |
| D-43 | CI runs on Linux and Windows | Development and the expected server are on Windows |
| D-44 | The accessibility lint plugin runs on ESLint 10 although it only declares support up to 9 | It works; ESLint 9 is no longer supported. pnpm shows one peer warning because of it |
| D-45 | No source maps in the website build | Everything in it is public |

## Made in Phase 02

| ID | Decision | Reason |
|---|---|---|
| D-50 | The website menu becomes a button below 1280 px | The approved header needs that width for logo, five links, language and button |
| D-51 | Mobile menu opens from the side of its button, with the quotation button and WhatsApp inside | New design, needs approval |
| D-52 | Dashboard menu: drawer below 768 px, icons with a drawer up to 1024 px, the user's choice above | New design, needs approval |
| D-53 | Dashboard search bar left out for now | It has nothing to search yet. Each list gets its own search in Phases 08 and 09 |
| D-54 | Screens that do not exist yet say so and name their phase | No fake buttons |
| D-55 | Language and sidebar choice are stored in the browser until Phase 04 | There are no user accounts yet |
| D-56 | Comparison pictures are taken on Linux only | Each system draws letters slightly differently |

## Made in Phase 03

| ID | Decision | Reason |
|---|---|---|
| D-60 | An issued quotation cannot be deleted or set back to draft | The draft design allowed both. Now the database refuses them |
| D-61 | Deleted services, categories, brands and products free their address or name | Otherwise a deleted item blocks a new one |
| D-62 | Locks are database triggers, not only API code | They also hold if the API has a fault |
| D-63 | The API never migrates Turso by itself | A production change needs a person and a backup |
| D-64 | Seeded rows have fixed ids and one fixed date | Two databases then agree on them, and an untouched row never looks newer than an edit |
| D-65 | Default card QR: the employee's own page | D-12, accepted |
| D-66 | The Turso test workflow creates the database `primeiis-test` and a one-hour token | Nobody copies database tokens by hand. The test erases that database on every run |
| D-67 | A new user gets a random temporary password, shown once | No email sending yet. The first sign-in demands a new password, and until then the API refuses everything else |
| D-68 | Users are disabled, not deleted | The audit log and quotations keep a name |
| D-69 | Nobody changes their own role or disables themselves, and one active owner always remains | Otherwise a wrong click locks everyone out |
| D-70 | Passwords: 12 characters, common and personal words refused, no forced symbols and no expiry | Length protects better than symbols, which people write down |
| D-71 | Visitor addresses are stored only as keyed codes, made with `HASH_SECRET` | Limits and the audit log can recognise an address without storing it |
| D-72 | The audit log is read by position ("older than this entry"), not by page number | New entries do not shift the pages |
| D-73 | Files stay on the computer during development, R2 in production | Everyone can run the project without a key. Production does not start without R2 |
| D-74 | A replaced picture keeps its id and gets a new address | Every place updates at once, and caches never show the old one |
| D-75 | Unused files are removed by a command, not by the server on its own | Two databases on one bucket would otherwise delete each other's files |
| D-76 | One request per file, with the file as the body | Real progress for each file, one refusal does not stop the others, and the access check comes before the upload |

## Made in Phase 06

| ID | Decision | Reason |
|---|---|---|
| D-77 | Hiding a section works in all templates, but each template keeps its approved order | C shows the steps of a request before the brands, A and B the other way round |
| D-78 | B also shows the breakers category and a list of the core services | Its approved picture left them out. All templates must show the same facts |
| D-79 | Names of services, categories and brands always come from the database | A's heading "Spare parts and equipment" is therefore "Spare parts and equipment supply", like the service |
| D-80 | Unknown contact details and the privacy link stay hidden | Visitors never see a [placeholder]. They appear when the dashboard has them |
| D-81 | Until Phase 09, both forms prepare a WhatsApp message | Nothing can be sent to the dashboard yet, and the page must not claim that it was |
| D-82 | Signed-in people with the right to activate can open `/ar?template=b` | Needed to approve the designs. Phase 07 adds signed links and the preview screen |
| D-83 | The motor pictures of B load last, and on phones, with reduced motion or with data saving only after a touch | They are 24 pictures |
| D-84 | A missing or damaged part never empties the page: template A, the approved texts, or a plain surface take its place | The error goes to the log |
| D-85 | Browser tests use small copies of the approved pictures | The repository stays small, and the tests need no storage account |

## Made in Phase 07

| ID | Decision | Reason |
|---|---|---|
| D-86 | Visitors see the last published content, not the newest edit | Switching the template must not publish unfinished work. "Publish changes" is a separate button |
| D-87 | One publication holds the content in both languages for all three templates | A switch only chooses, so it cannot change content |
| D-88 | The API draws the pages with the website's own code, built once more for the server | Both versions come from the same components and cannot differ |
| D-89 | Visitors notice a switch after 30 seconds at most | Cloudflare reads the small pointer file that often. Pages themselves never change within a version |
| D-90 | If the pointer cannot be written, the decision stays stored and is repeated every 30 seconds | The dashboard says that the website is still updating |
| D-91 | A finished page holds one language, so the language link loads a new page | It then works without the API and without scripts |
| D-92 | Preview links are signed, last 30 minutes and need no account. They replace D-82 | They can be sent to the client for an opinion |
| D-93 | The storage keeps the last 5 versions, the database the last 20 publications | Older ones are not needed: going back draws the pages again |
| D-94 | A picture that visitors still see cannot be deleted, even if nothing uses it after an edit | Publish first, then delete it 10 minutes later, when everyone has the new version |
| D-95 | Editors open the templates screen to publish their changes, without the buttons for switching | They may already publish, and it was the only place for it |
| D-96 | If a publication cannot be read, the one before is used, never the unpublished edits | Finished pages stay as they are, and a person can publish again |
