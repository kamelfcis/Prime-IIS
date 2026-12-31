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

## Made in Phase 08

| ID | Decision | Reason |
|---|---|---|
| D-97 | A new entry is hidden until someone switches it on | Nothing half finished reaches the next publication |
| D-98 | Saving, showing and publishing are separate steps on every content screen | Several edits go live together, after a look at the preview |
| D-99 | Preview links can show drafts. Whoever may publish can create them. The signature covers this choice | Editors check their own work. A link for the published version cannot be turned into one that shows drafts |
| D-100 | A form sends the version it was opened with, and the API refuses it if there is a newer one | Two people cannot overwrite each other unseen. Moving an entry does not count as a new version |
| D-101 | Each template has its own section order, starting with the approved one | The three designs order their sections differently |
| D-102 | Single products can be managed, but the website does not show them (D-09) | No design for their page is approved |
| D-103 | A brand logo needs a note about where the owner's permission is kept | Without permission, the website shows the name only. The note never reaches visitors |
| D-104 | Categories and brands with products cannot be deleted | The products would lose their place |
| D-105 | The privacy page exists only with a text in both languages | The text is the client's (M6). A link to an empty page would be worse than none |
| D-106 | Overview, mission and vision are edited here but not shown on the website | No approved homepage has them. The company profile uses them in Phase 09 |
| D-107 | New fields in a publication need a default | Publications from before an update stay readable |

## Made in Phase 09

| ID | Decision | Reason |
|---|---|---|
| D-108 | Amounts are counted in whole piastres, quantities in thousandths, and each line is rounded half up | No rounding surprises. The accountant can still change the rule (D-13) |
| D-109 | A quotation is a PDF only after issuing. A draft is shown on the screen and marked as one | Nobody sends an unfinished offer by mistake |
| D-110 | The PDF is drawn from the copy stored at issuing, made once, and kept in private storage | Later changes of prices, address or logo text cannot alter it |
| D-111 | The browser that prints cannot run scripts or load anything | The text comes from customers |
| D-112 | A visitor's request also works without the server: a ready WhatsApp message (replaces D-81) | No request gets lost |
| D-113 | One address can send 5 requests in 10 minutes, and a hidden field catches simple programs | No captcha, which would annoy real customers |
| D-114 | A copy of an issued quotation remembers its origin and has no end date | The old date has probably passed |
| D-115 | The address of a digital card never changes and is never given to someone else | It is printed on paper |
| D-116 | A digital card is public only while its switch is on | An employee who leaves disappears at once, although the printed code stays |
| D-117 | A version of the company profile stores only what differs from the 16 approved pages | The approved design stays the source, and "back to the original" always works |
| D-118 | A detail that the company has not given is left out of the profile. A text in [brackets] stops the approval | No customer sees a gap or a made-up detail |
| D-119 | Nobody gets the profile before a person approves. The link works 14 days and 10 downloads, and only its hash is stored | The specification asks for approval, and a stolen database opens nothing |
| D-120 | The file behind a link opens after a click | Mail programs look at every link and would use up the downloads |
| D-121 | An email is stored first and sent afterwards, up to 6 tries over about 13 hours. Our id goes along, so the provider sends it only once | A short failure loses nothing, and nobody gets the same email twice |
| D-122 | A quotation becomes "sent" when the email has left, not when the button is pressed | The status says what really happened |
| D-123 | Outside production, only listed addresses get emails | A test can never reach a real customer |
| D-124 | When emails are connected, the link to the profile goes to the customer only. Without them, the dashboard shows it once | The work goes on without the provider, and fewer people see the link |
| D-125 | The content policy is a part of the built page, not of a server setting | The finished pages, the dashboard and the local tests all get the same rules |
| D-126 | The first screen loads its two fonts early | Without it, the Arabic text changed its size while people read |
| D-127 | Firefox and WebKit run the same journeys in GitHub Actions, without comparing pictures | Each browser draws letters a little differently |

## Made in Phase 11

| ID | Decision | Reason |
|---|---|---|
| D-128 | A release is built elsewhere and arrives on the server as one checked file (replaces the runner in ARCHITECTURE) | Other live projects share the server. It never builds, and no outside program can start anything on it |
| D-129 | The API uses port 4310, an own Node, an own tunnel and accounts of its own, all in `C:\PrimeIIS` | Port 4000 and the installed Node belong to other projects |
| D-130 | The API may use at most 512 MB for its data and runs with a lower priority | The other projects come first when the server is busy |
| D-131 | Keys are typed on the server by a person and stored in one private file | They never pass through chat, GitHub or a log |
| D-132 | A backup is a complete SQLite file, and restoring needs an empty database | Any tool can read it, and a restore can never mix with other data |
| D-133 | Asked for by the owner on 2026-12-31: sections arrive while scrolling, the menu glides, and the header stays at the top (72 px on phones). It uses the browser's own functions and no library | A library that takes over the wheel feels foreign on some devices. Pages stay complete without scripts, on paper and with reduced motion |
| D-134 | Asked for by the owner on 2026-12-31: the brands pass by as a belt, and the dashboard decides for each brand whether its logo or its name appears. Replaces the rule in D-103 that a logo needs a written permission: the field now notes the source and whether there is a permission | The owner decides about the use of the logos. The notice that no authorised dealership is claimed stays below them |
| D-135 | Everything that moves for longer than five seconds has a button to stop it | WCAG 2.2.2 |
| D-136 | On phones the products are one row to swipe through, and a bar with the quotation and WhatsApp stays at the bottom until the form | The page is a fifth shorter, and the request is always one touch away |
| D-137 | The styles stay in a file of their own | Written into the page they made the first picture later: 1.05 s against 0.85 s, the middle of five runs each |
| D-138 | Titles for search engines begin with what people look for, and the company is described with its services | Asked for by the owner on 2026-12-31 |
| D-139 | Template A below 1024 px starts with the picture cut at an angle, then navy with the form in a white card (chosen by the client out of three drawings) | The angled cut of the wide layout was lost on phones |
| D-140 | Buttons of the website have white text on a deeper orange (`#E8650C` to `#C95206`), 19 px and bold. WhatsApp has its own green button and its real mark (Simple Icons, CC0). The dashboard keeps its buttons | White on the brand orange reaches a contrast of 2.8 only. Large bold text needs 3, and the new colors give 3.3 to 4.5 |
| D-141 | No `_redirects` file. `assets/404.html` answers for missing files | Cloudflare Pages shows `index.html` for unknown addresses by itself. The rule for every address did the same for missing files, and `_headers` then let them be kept for a year. Cloudflare never keeps a 404 |
