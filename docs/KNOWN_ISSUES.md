# Known issues

| ID | Severity | Issue | Plan |
|---|---|---|---|
| K-02 | High | The repository is public | Owner's choice for now (D-01). No server details, customer data or secrets are committed, and no runner is installed until it is private |
| K-03 | Low | Real Turso tests run only in GitHub Actions. Resend tests will do the same in Phase 13 | Works for Turso |
| K-04 | Medium | Turso Free keeps one day of restore history | Daily export to private storage, Phase 11 |
| K-06 | Medium | The mobile menu, collapsed sidebar and wide-screen layout are new designs | Built in Phase 02, waiting for approval |
| K-07 | Medium | Missing dashboard screens have no approved design | Shown for approval in their phase |
| K-08 | Low | Linktree's WhatsApp links lack the country code | Client edits Linktree |
| K-09 | Low | The LinkedIn link is a personal profile | Client decides |
| K-11 | Low | Prices of external services can change | Check again in Phase 11 |
| K-12 | Low | The first script is 432 KB (about 135 KB compressed), mostly React and its router | Accepted. The measured speed is above the target (see TEST_REPORT) |
| K-13 | Low | Each horizontal logo SVG is 31 KB (11 KB compressed), partly embedded origin data | The website uses it from the library. A lighter copy can replace it there |
| K-14 | Medium | The secret `TURSO_API_TOKEN` opens the whole Turso account | Phase 04 changed the schema, so the job ran again. Delete the secret, and the token in Turso, after this phase. The job then shows as skipped. Add a new one when the schema changes |
| K-15 | Low | Two old packages inside the migration generator are marked as deprecated | Development only, not in the product. Goes away with Drizzle 1.0 |
| K-16 | Low | A stranger who knows a user's email can pause that account's sign-in for 15 minutes with five wrong passwords | Accepted: the alternative is unlimited guessing. Open sessions keep working, and the audit log shows it. Phase 11 can add a Cloudflare rule in front of the sign-in address |
| K-17 | Low | A forgotten password needs the owner, or the server command for the owner | Email reset can follow when sending email works, Phase 13 |
| K-18 | Medium | No second factor at sign-in | Not in the specification. Recommended for owners before launch, as a separate decision |
| K-20 | Low | Cloudflare placed both buckets in Eastern North America | Pictures come from Cloudflare's cache near the visitor, so only the first request is slower. While the buckets are empty they can be created again in Europe |
| K-21 | Low | The original of an uploaded picture is not kept, only WebP up to 2400 px | Enough for the website. Keep originals for print elsewhere |
| K-23 | Medium | The pages name the files of one website build. If Cloudflare removes those files before the API has drawn the pages again, visitors see a page without its styles for a moment | Phase 11 sets the order: first the new files beside the old ones, then the API, then the old files go |
| K-24 | Low | Switches from two servers at once are refused by the database, but both draw their pages first | Only one API runs (see ARCHITECTURE) |
| K-25 | Low | Texts of the privacy page have headings, paragraphs and lists, but no links or bold text | Enough for a policy. An editor for rich text would bring more risk than use |
| K-26 | Low | A deleted service, category, brand or product stays in the database, but the dashboard cannot bring it back | A developer can. A recycle bin can follow if the client needs it |
| K-27 | Medium | No email leaves yet. The Resend key and the verified domain are missing | Everything else is built. Phase 13 connects it and tests real delivery |
| K-28 | Low | "Sent" means that Resend accepted the email. The dashboard does not yet learn about delivered or bounced ones | A webhook from Resend in Phase 13 |
| K-29 | Low | The PDF of the profile is about 7 MB because of its pictures | Customers get a link, not an attachment |
| K-30 | Low | The public forms have a hidden field and limits, but no Turnstile | Add it if spam arrives after the launch |
| K-31 | Low | Speed was measured on a local copy with compression like Cloudflare's | Measure again on the real address in Phase 11 |
| K-32 | Medium | A file that is missing under `/assets/` is answered with the page `index.html` and kept in Cloudflare's cache for a year. Nobody may ask for a new file before Cloudflare Pages has it | Purge that one address in Cloudflare if it happens. A rule for missing files follows |
