# Decisions

## Open: need an answer

"Before" is the phase that cannot start without it. If nothing is said when a phase is approved, the recommendation applies, except where marked **must answer**.

| ID | Question | Recommendation | Before |
|---|---|---|---|
| D-01 | The GitHub repository is public. Make it private? | **Must answer.** Yes. It is a client system, and the deployment runner is unsafe on a public repository | 01 |
| D-02 | Cloudflare Pages, or Workers static assets? Cloudflare now recommends Workers for new projects; Pages still works | Stay with Pages as specified. The code will avoid Pages-only features, so moving later is small | 01 |
| D-03 | Render pages on publish, stored in R2 (see ARCHITECTURE) | Yes | 01 |
| D-04 | Separate headline and first-screen text for each template | Yes. The approved designs already differ | 06 |
| D-05 | Server operating system, memory and disk, and what else runs on it | **Must answer.** At least 2 GB of free memory is needed for PDF creation | 11 |
| D-06 | Cloudflare Tunnel for the API instead of open web ports | Yes | 11 |
| D-07 | Full company name: "Systems" or "System"? | **Must answer.** "Systems", as in the approved logo | 06 |
| D-08 | Inner pages for services, categories and brands? | Start with the homepage, contact, privacy and digital cards. Add others once designed | 06 |
| D-09 | Individual products, or categories only? | Build the table and screen, keep it hidden on the website until there is real data | 08 |
| D-10 | Main language and addresses | Arabic first: `/ar/…` and `/en/…`; `/` goes to `/ar/` | 06 |
| D-11 | Width above 1536 px | Grow the container to 1600 px and scale headlines slightly; full-width pictures continue to the edge | 02 |
| D-12 | QR on business cards: Linktree, or each employee's own page? | Employee page, with a switch back to Linktree. Printed cards cannot be changed, so decide before printing | 09 |
| D-13 | Quotation rounding, VAT, currencies, terms, number format | **Must answer**, by the client's accountant | 09 |
| D-14 | Who hosts the mailboxes | Zoho Mail, unless mailboxes already exist | 11 |
| D-15 | Dashboard address | `www.primeiis.com/admin` | 02 |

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
