# Design system

Everything is in `packages/design-system`. The approved `tokens.json` and `dashboard-tokens.json` are the source, copied unchanged. A test compares their checksums with the approved files. `pnpm tokens` builds the CSS variables and Tailwind theme from them, so no value is typed by hand.

Values that the approved designs use but the token files lack are in `extensions.json`: headline sizes of A, B and C, layer order, the collapsed sidebar and the wide container.

To see every component in every state, run `pnpm dev` and open `/gallery/ar` or `/gallery/en`. The gallery is left out of production builds.

## Resolving the name clash

The shadcn/ui names win, because its components depend on them. Dashboard names that mean something else get a new name:

| Dashboard token | Becomes | Value |
|---|---|---|
| `--accent` | `--primary` | `#F97316` |
| `--accent-fg` | `--primary-foreground` | `#10243A` |
| `--accent-hover` | `--primary-hover` | `#FB8A38` |
| `--muted` (text) | `--muted-foreground` in the dashboard | `#4B5864` |
| `--canvas` | `--surface-canvas` | `#F6F8FA` |
| `--panel` | `--card` | `#FFFFFF` |
| `--row-hover`, `--stage` | same names | unchanged |
| `--line` | `--border` | `#DAE1E7` |
| `--line-strong` | `--input` | `#82909D` |
| `--side*` | `--sidebar*` | unchanged |
| `--st-*` | `--status-*` | unchanged |

## Token coverage

| Needed | Available | Note |
|---|---|---|
| Brand and semantic colours, light and dark | ✓ | Dashboard dark mode is not designed and not planned |
| Typography | ✓ 9 styles | Website headlines go up to 88 px; the largest token is 72 px. Added: `hero-a`, `hero-b`, `hero-c`, `section` |
| Spacing, radii, shadows, grid | ✓ | |
| Breakpoints | ✓ 640, 768, 1024, 1280, 1536 | Above 1536 the container grows to 1600 px, and headlines grow up to 12% |
| Motion | ✓ 120, 200, 480 ms | |
| Hover, focus, status | ✓ dashboard | Disabled and pressed states added |
| Layer order (z-index) | ✓ | Added |

Two artwork colours are outside the tokens: copper `#C46A35` in C's motor drawing and near-black `#181C23` behind B's motor. They stay as named illustration colours.

## Rules

- Orange buttons carry navy text (5.6:1). Orange text on white uses `#B84A06`.
- Barlow for headlines, IBM Plex Sans for text, IBM Plex Sans Arabic for Arabic. Fonts are hosted with the site.
- One 12° lean per layout.
- Logical CSS only (`margin-inline`, `inset-inline`), so Arabic needs no separate stylesheet. Linting refuses `left` and `right`, and any colour that is not a token.
- Part numbers, phones, emails and prices are always left to right.
- Touch targets are 44 px at least.

## Components

| Component | Notes |
|---|---|
| Button | 6 looks, 3 sizes, loading and disabled |
| Field, Input, Textarea, Select, Switch | Label, hint and error are connected for screen readers. Emails and phones stay left to right |
| Dropdown menu | Full keyboard use |
| Card, Tabs, Badge, Tooltip | |
| Dialog | Fills the screen on phones |
| Drawer | Opens from the start or end of the reading direction |
| Confirm dialog | Stays open and explains when the action fails |
| Data table | Becomes a list of cards on phones |
| Pagination | |
| Toast | |
| Skeleton, loading, empty and error states | |
| Media picker | Waits for real pictures in Phase 05 |

They follow the shadcn/ui approach: Radix behaviour, our own code and tokens. Wrap a page in `UiProvider` to give all of them the language and direction.
