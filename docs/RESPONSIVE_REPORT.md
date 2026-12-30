# Responsive report

## Phase 02: website frame, dashboard shell and components

Automated in Chromium on every pull request. Six page types, two languages, 11 widths: 320, 375, 390, 430, 768, 1024, 1280, 1440, 1920, 2560 and 3840 px, so 132 cases.

| Check | Result |
|---|---|
| Sideways page scrolling | None |
| Text cut off, controls outside the window, controls that overlap | None |
| Stretched pictures | None |
| Buttons, links and fields under 44 px high | None |
| axe accessibility scan at 390 and 1440 px, and with each dialog open | No faults |
| Mobile menus: focus, Escape, backdrop, scroll lock, closing after a choice | Pass, in both directions |

Pictures: [phase-02 folder](evidence/phase-02) and `tests/e2e/__screenshots__`.

Not covered yet: Safari and Firefox (Phase 10), real phones, and the templates themselves (Phase 06).

## Phase 10: the whole system

36 views of the website, dashboard, cards, private links and component gallery fit all 11 widths in both languages. That makes 792 cases, checked on every pull request. axe finds nothing at 390 and 1440 px.

Daily work was also done from start to end at 375 px with touch: asking for an offer, writing and issuing a quotation, editing an entry, and adding a picture.

| Pictures at all 11 widths | |
|---|---|
| Website | [website](evidence/phase-10/website.webp) |
| Overview | [overview](evidence/phase-10/overview.webp) |
| Quotation | [quotation](evidence/phase-10/quotation.webp) |
| Company profile | [profile](evidence/phase-10/profile.webp) |

Looking at these pictures showed one fault that the tests did not see: names of profile pages were broken inside a word at 320 and 1280 px. Fixed.

Not covered: real phones. The tests use the browser engines on a computer.

## Phase 08: content screens

Ten new views (services, categories, new product, brands, sections, template texts, privacy, company settings, social links, search engines) and the new overview pass the same checks at the same 11 widths in both languages. Below 1024 px, the form of an entry opens in a window that fills a phone screen.

## Phase 00 baseline: the existing design files

Measured in Chromium on 2026-12-29. These are measurements of the prototypes, not of the final product.

**Website, 6 pages x 11 widths (320 to 3840 px)**

| Check | Result |
|---|---|
| Sideways page scrolling | None in all 66 cases |
| Mobile menu | **None exists.** Links wrap onto two lines, and the header takes about a quarter of the first screen at 390 px |
| Links, buttons and fields under 44 px high | 10 to 16 per page |
| Large screens | Content stops at 1280 px. At 3840 px it fills a third of the width, and B's motor falls below the first screen |
| axe accessibility scan at 1280 px | Two moderate findings on each page: no `main` landmark, and content outside landmarks |
| Page length at 390 px | 7,800 to 9,700 px |

**Dashboard, 11 screens x 6 widths (320, 390, 768, 1024, 1440, 3840 px)**

| Check | Result |
|---|---|
| Sideways page scrolling | None in all 66 cases |
| Mobile sidebar | Opens and closes. No backdrop or close button, Escape does not close it, and the page behind still scrolls |
| Collapsed desktop sidebar | Does not exist |
| axe scan at 1440 px | Services, products, brands, cards and profile have one critical finding type (`aria-selected` on elements that do not allow it). Profile also has buttons inside buttons |

Pictures: [baseline folder](evidence/baseline).

These points are known and are planned for Phases 02 and 06. The mobile menu, collapsed sidebar and large-screen layout are new design work and will be shown for approval.

**Download size to watch:** B's 24 motor frames are 1.4 MB. Loading them all at once would put the mobile speed target at risk. The plan is to load one frame first and the rest when the visitor starts to drag.
