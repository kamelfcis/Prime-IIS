# Responsive report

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
