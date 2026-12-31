# Test report

## Commands

| Command | Does |
|---|---|
| `pnpm check` | Formatting, linting, types, secret scan, unit and API tests, build |
| `pnpm test:cloud` | Tests against real Turso. Runs only in the Turso workflow |
| `pnpm test:e2e` | Builds everything, then runs the browser tests |

## Motion, brands, phones and search engines, 2026-12-31

| Check | Result |
|---|---|
| Unit and API tests | 567 passed, 1 skipped |
| Browser tests, Chromium | 359 of 359 passed |
| Pictures of the website | Renewed for the new brands and phone view, and looked at |
| Lighthouse, mobile, local copy, the middle of three runs | Speed 99 to 100 in all templates and languages, the rest 100 |
| PageSpeed Insights on www.primeiis.com, before this release | Mobile 99, 100, 92, 100. Desktop 100 in all four, after Cloudflare's analytics script was switched off |

**Found and fixed:** template C first fell to 90 for speed, because its largest text began invisible. With reduced motion, delayed texts still waited. Cloudflare put its analytics script into every page although it was never chosen, and the page's policy blocked it with an error.

**Not tested yet:** Safari and Firefox with these changes. They run in GitHub Actions before the merge.

## Phase 10, 2026-12-30

| Check | Result |
|---|---|
| Unit, component and API tests | 563 of 563 passed. The real R2 tests run in GitHub Actions |
| Browser tests, Chromium | 345 of 345 passed |
| GitHub Actions, 2026-12-31 | Unit and API tests on Linux and Windows: 563 passed, 1 skipped. Browser tests: Chromium 345, Firefox 294, WebKit (Safari) 294 passed. One WebKit test needed a second try |
| Found by Firefox and WebKit | A library tried to write code at run time, which our content policy refused. The printed quotation had a wrong list structure for screen readers. Both are fixed. Four tests depended on one browser or on another test, and are corrected |
| Types, linting, formatting, secret scan, build | Passed |

**Speed.** Lighthouse, mobile, the middle of five runs. The targets are 90 for speed and 95 for the rest. Measured on a local copy with compression like Cloudflare's.

| Template | Language | Speed | Accessibility | Practices | Search engines | Largest picture or text | Blocked | Movement | Size |
|---|---|---|---|---|---|---|---|---|---|
| A | Arabic | 98 | 100 | 100 | 100 | 1.60 s | 168 ms | 0.002 | 596 KB |
| A | English | 99 | 100 | 100 | 100 | 1.60 s | 88 ms | 0.000 | 522 KB |
| B | Arabic | 98 | 100 | 100 | 100 | 1.45 s | 150 ms | 0.009 | 593 KB |
| B | English | 99 | 100 | 100 | 100 | 1.45 s | 108 ms | 0.000 | 519 KB |
| C | Arabic | 100 | 100 | 100 | 100 | 0.91 s | 69 ms | 0.000 | 450 KB |
| C | English | 100 | 100 | 100 | 100 | 0.79 s | 82 ms | 0.000 | 397 KB |

**Load on a computer with 2 cores.** 50 visitors at once: 518 answers per second for the website's content, 95 % within 154 ms, no errors. 10 people in the dashboard at once: 95 % within 150 ms. The database was a local file. Turso adds the way over the network.

**New kinds of tests**

| Test | What it proves |
|---|---|
| `quality.spec.ts` | The 15 screens of the menu show that they load, say when loading fails, and recover. Five lists say when they are empty. Every kind of button on 16 screens does something, and a refused change is reported. On six pages, the first 45 steps of the keyboard show where it is |
| `phone.spec.ts` | Daily work at 375 px with touch |
| `hostile.test.ts` | No address and no form can be broken with strange input |
| `audit.test.ts` | Each change writes one entry in the log. A new action without a test fails |

**Faults found, now fixed**

| Severity | Fault |
|---|---|
| **High** | Every finished page of the website told search engines to leave it out, so Google would never have shown the website |
| Medium | The pages had no content policy, although SECURITY.md said so |
| Medium | Template B in Arabic reached 87 for speed, because the text moved when its font arrived |
| Low | Names of profile pages were broken inside a word at some widths |
| Low | "Add" did nothing while the empty form was already open. It is now switched off there |
| Low | SECURITY.md named Turnstile, which is not built in |

**Not tested:** real phones, screen readers used by a person, an independent penetration test, and someone from the client trying the main tasks.

## Phase 09, part 2, 2026-12-30

| Check | Result |
|---|---|
| Unit, component and API tests | 558 of 558 passed. The real R2 tests run in GitHub Actions |
| Browser tests, Chromium | 247 of 247 passed |
| QR code | Read back from the drawn card by a decoder, and its page opened without an account |
| Company profile | 16 pages in each language compared one by one with the approved PDFs. Pages 14 and 15 differ on purpose, because missing details are left out |
| Emails | Sent to a stand-in for Resend: attachment, texts, retries, two servers at once, a server that stops while sending |
| **Real emails** | **BLOCKED**, no key. Phase 13 |
| Types, linting, formatting, secret scan, build | Passed |

**Faults found, now fixed**

- After saving a new employee, the form stayed on "new", so saving again made a second one.
- A long email address as a heading made the page scroll sideways on phones.
- Phone numbers in Arabic hints were shown in the wrong order.
- Pictures were missing in the preview of the profile on a local server.
- The automatic review (CodeRabbit) found 20 points, all fixed. The important ones: a late email could end a newer link, a server that stopped at the wrong moment left a sent quotation as "issued", and links were wrong when the website in the settings is a page such as /en.

**Were the tests able to fail?** 13 rules were broken one at a time. The tests noticed 12, and the test for the last one was extended.

**Not tested:** delivery to real mail programs such as Outlook and Gmail, and a card printed on paper and scanned with a phone.

## Phase 09, part 1, 2026-12-30

| Check | Result |
|---|---|
| Unit, component and API tests | 487 of 487 passed |
| Browser tests, Chromium | 218 of 218 passed |
| PDF | Printed by a real Chromium in Arabic and English, one page and several. Letters are connected and can be copied |
| Types, linting, formatting, secret scan, build | Passed |

**The browser test** sends a request on the website as a visitor, finds it in the dashboard, turns it into a quotation, issues it and downloads the PDF.

**Faults found, now fixed**

- The new form made the first script of the website 100 KB larger.
- The live preview slid under the header while scrolling, also on the text screen of Phase 08.
- The automatic review (CodeRabbit) found 13 points, all fixed. The important one: a browser that hangs while printing would have blocked every later PDF.

**Not tested:** the PDF on the real server (Phase 11), printing on paper, and the totals by the accountant.

## Phase 08, 2026-12-30

| Check | Result |
|---|---|
| Unit, component and API tests | 423 of 423 passed |
| Browser tests, Chromium | 204 of 204 passed |
| Approved homepages | The screenshots of A, B and C are unchanged, although their sections can now be moved and hidden |
| **Real Cloudflare R2** | 4 of 4 passed: public picture, private document, website pointer, deleting. In GitHub Actions |
| Types, linting, formatting, secret scan, build | Passed |

**The content test** works like an editor: upload a picture, add a service, look at the preview, publish. It then reads the website without an account and without scripts, and finds the service in both languages and all three templates. Other tests change a headline and the section order, hide a section, add a phone number and the privacy page, and put everything back.

**Faults found, now fixed**

- The new footer made all three approved homepages 10 px taller.
- On phones, "Delete" stood in a fixed bar while "Save" was further down. Both are now at the end of the form.
- The automatic review (CodeRabbit) found 15 points, all fixed. The important ones: typed text got lost during a search, when the window became smaller, or while a save was still running, and an empty tax field became 0 %.

**Were the tests able to fail?** 18 rules were broken one at a time. The tests noticed 16. For the other two (unusual link types, and switching a section while its text is being edited) the tests were extended and now notice them. Nine more rules from the review were broken too, and all were noticed.

**Not tested:** the website on Cloudflare Pages (Phase 11), real phones, Safari and Firefox (Phase 10).

## Phase 07, 2026-12-30

| Check | Result |
|---|---|
| Unit, component and API tests | 328 of 328 passed |
| Browser tests, Chromium | 146 of 146 passed |
| **Real Cloudflare R2** | **BLOCKED.** Waits for the key (K-19). The test now covers the third bucket too |
| **Cloudflare Pages Function** | Its code runs in tests and in the local preview. Not yet on Cloudflare, because the project is created in Phase 11 |
| Types, linting, formatting, secret scan, build | Passed |

**The switching test** goes A, B, C, A in the dashboard. After each step it opens the website without scripts and without an account, like a search engine. Headline, title, description, addresses and content are compared with the start.

**Faults found, now fixed**

- Large parts of the finished pages were hidden until a script ran, so search engines could have missed them.
- After loading another page in the same tab, the browser jumped to the scroll position of the page before.
- The safety headers forbade every frame, which would have blocked the preview window on Cloudflare. They also do not apply to pages from a function, so the function sends its own.
- The automatic review (CodeRabbit) found 9 points, all fixed. The two important ones: a damaged publication could have shown edits that nobody published, and editors had no way to publish a replaced picture.

**Were the tests able to fail?** Six rules were broken one at a time. The tests noticed four. For the other two (another server is faster, one part of a page cannot be drawn) the tests were extended and now notice them.

**Not tested:** real R2 and Cloudflare, and the switch under many visitors.

## Phase 06, 2026-12-30

| Check | Result |
|---|---|
| Unit, component and API tests | 288 of 288 passed |
| Browser tests, Chromium | 133 of 133 passed |
| **Real Cloudflare R2** | **BLOCKED.** Waits for the key (K-19) |
| Types, linting, formatting, secret scan, build | Passed |

**Compared with the approved designs.** Both versions were drawn at 1440 px in both languages with the original pictures and put side by side. Heights of the sections in English, approved / built:

| Section | A | B | C |
|---|---|---|---|
| First screen | 687 / 697 | 1174 / 1175 | 761 / 761 |
| Products | 686 / 686 | 1083 / 1519 (D-78) | 859 / 867 |
| Services | 1333 / 1333 | 367 / 563 (D-78) | 1028 / 1020 |
| Brands | 539 / 539 | 523 / 515 | 507 / 515 |
| Support or steps | 666 / 674 | 630 / 628 | 463 / 471 |
| Quotation | 722 / 732 | 722 / 732 | 722 / 732 |
| Profile | 262 / 262 | 262 / 262 | 262 / 262 |

This was a comparison by eye and by position, not pixel by pixel, because the content differs on purpose in the places above. From now on, saved pictures of all three templates show every change.

**Faults found, now fixed**

- In Arabic, the forms were 47 px wider than a 320 px phone.
- The names on the bright breaker picture in B were hard to read.
- A link to a section, such as `/en#quote`, opened at the top because the content arrived later.
- The numbers on B's motor had names that voice control could not match.

- The automatic review (CodeRabbit) found 15 points, all minor, all fixed. Examples: a prepared WhatsApp message kept the old part number, links led to a hidden quotation form, and keyboard focus got lost when a page loaded slowly. While fixing them, a new test found that B's motor could stay still after the first touch.

**Were the tests able to fail?** Four rules were broken one at a time: drafts hidden, no half animation, the fallback template, hidden sections. The tests noticed all four.

**Not tested:** real phones, Safari and Firefox (Phase 10), and speed over a slow connection (Phase 10).

## Phase 05, 2026-12-30

| Check | Result |
|---|---|
| Unit, component and API tests | 262 of 262 passed |
| **Real Cloudflare R2** | **BLOCKED.** The test and its workflow are ready and wait for the key (K-19) |
| Browser tests, Chromium | 99 of 99 passed, with a real upload, replacement and deletion on local storage |
| Import of the owner's 66 files, local storage | 66 uploaded, second run 0, originals unchanged |
| Types, linting, formatting, secret scan, build | Passed |

**Faults found, now fixed**

- The automatic review (CodeRabbit) found 10 points, all fixed. The important ones: two imports at the same moment, or a clean-up during a replacement, could remove files that were in use. Every save now has its own address.
- The browser tests could have used the real buckets if a developer had an R2 key in `.env`.

**Were the tests able to fail?** Five protections were removed one at a time: uses before deleting, the right for a document, the end of a link, its signature, and the pixel limit. The tests noticed all five.

**Not tested:** real R2, many uploads at the same time, and pictures straight from an iPhone (HEIC is refused; iPhones normally send JPEG to a web page).

## Phase 04, 2026-12-30

| Check | Result |
|---|---|
| Unit, component and API tests | 209 of 209 passed |
| **Real Turso database** | 15 of 15 passed, with the new migration |
| Browser tests, Chromium | 87 of 87 passed |
| Types, linting, formatting, secret scan, build | Passed |
| Known faults in product packages (`pnpm audit`) | None |

**Were the tests able to fail?** Six protections were removed one at a time. The tests noticed four. The other two back each other up (the status check and the deleted session of a disabled user), so the test now checks each one alone.

**Faults found, now fixed**

- A failed database query wrote all its values into the log, including password hashes and emails. The log now keeps only the query and the reason.
- A sign-in that ran at the same moment as a password reset could keep its session.
- The users table made the page one pixel too wide at 768 px. The fault was in the shared table, so it is fixed for every screen.
- The logo on the sign-in page was outside the page regions that screen readers use.

**No outside review yet:** the automatic reviewer (CodeRabbit) reached its free limit on this pull request.

**Not tested:** the `__Host-` cookie in a real browser over HTTPS (its content is checked, and Phase 11 tests it on staging), and the visitor's address through the real Cloudflare Tunnel.

## Phase 03, 2026-12-29

| Check | Result |
|---|---|
| Unit, component and API tests | 123 of 123 passed, 30 of them for the database package |
| **Real Turso database** | 15 of 15 passed |
| Browser tests, Chromium | 60 of 60 passed |
| Types, linting, formatting, secret scan, build | Passed |

Fourteen of the Turso tests are the same rules as on the local file: migrations, create, read, change and delete, data kept after closing, rollback, broken references, value lists, locked quotations, the audit log and repeated seeding. The last one moves content from a local file to Turso.

**Faults found, now fixed**

- The Phase 00 draft allowed deleting an issued quotation, or setting it back to draft.
- The transfer reported untouched base data as newer in the target and refused to work.
- An automatic review (CodeRabbit) found 10 points, all fixed. The important ones: `INSERT OR REPLACE` got around the locks, the author of an audit entry could be changed, an attached quotation PDF could be swapped, a database address could switch encryption off, and the transfer could overwrite an edit made at the same moment.
- On Windows, the test clean-up failed after all tests had passed.

**Also tried by hand:** the API on an unreachable database stops with exit code 1, and `/ready` reports the database.

**Not tested:** speed with much data, and restoring a backup (Phase 11).

## Phase 02, 2026-12-29

| Check | Result |
|---|---|
| Unit, component and API tests | 89 of 89 passed |
| Browser tests, Chromium | 60 of 60 passed |
| Types, linting, formatting, secret scan, build | Passed |
| Colour contrast of 16 token pairs | All pass WCAG AA |

**Faults that the browser tests found, now fixed**

- Choosing a section in the mobile menu could scroll the page back to the top, because focus returned to the menu button.
- After a choice in the dashboard drawer, focus stayed on the menu button instead of the new screen.
- The logo in the collapsed sidebar was stretched by 4%.
- The logo link on phones was 40 px high instead of 44.

The media picker was tested with sample pictures, not with real storage.

## Phase 01, 2026-12-29

| Check | Result |
|---|---|
| Unit and API tests | 36 of 36 passed |
| Browser tests, Chromium | 7 of 7 passed |
| Types, linting, formatting, build | Passed |
| Known vulnerabilities in production packages | None reported |

Everything above uses the real API and website builds. No database, storage or email service is involved yet, so there are no stand-ins.

**Also tried by hand**

| Case | Result |
|---|---|
| Wrong port setting | Stops with exit code 1 and names the setting |
| Port already in use | Logs the reason and stops |
| Stop signal on Linux | Finishes and exits with code 0 |
| API started from another folder | Works |
| `pnpm dev` | Website and API both answer |
| A planted key in a file | Secret scan fails and does not print the key |

GitHub Actions: Linux, Windows and browser jobs passed on [pull request 1](https://github.com/kamelfcis/Prime-IIS/pull/1).

An automatic review of that pull request (CodeRabbit) found five small faults: the example settings file made the website build use React's development version, an unknown language kept the previous reading direction, a broken connection was reported as a wrong answer, the README steps were in the wrong order, and the secret scan gave a false alarm on empty settings. All are fixed.

A test found one fault, now fixed: a wildcard in `WEB_ORIGINS` gave an unclear crash message instead of naming the setting.

**Not tested:** running as a Windows service (Phase 11), browsers other than Chromium (Phase 10).

GitHub Actions results are on the pull request of each phase.
