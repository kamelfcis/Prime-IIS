# Design system

`Design-Tokens/tokens.json` is the single source. A script generates the CSS variables and Tailwind theme, so values are never typed by hand.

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
| `--line` | `--border` | `#DAE1E7` |
| `--line-strong` | `--input` | `#82909D` |
| `--side*` | `--sidebar*` | unchanged |
| `--st-*` | `--status-*` | unchanged |

## Token coverage

| Needed | Available | Note |
|---|---|---|
| Brand and semantic colours, light and dark | ✓ | Dashboard dark mode is not designed and not planned |
| Typography | ✓ 9 styles | Website headlines go up to 88 px; the largest token is 72 px. Three fluid headline sizes will be added |
| Spacing, radii, shadows, grid | ✓ | |
| Breakpoints | ✓ 640, 768, 1024, 1280, 1536 | 1920 and up needs a rule, see D-11 |
| Motion | ✓ 120, 200, 480 ms | |
| Hover, focus, status | ✓ dashboard | Disabled and pressed states will be derived |
| Layer order (z-index) | ✗ | To add |

Two artwork colours are outside the tokens: copper `#C46A35` in C's motor drawing and near-black `#181C23` behind B's motor. They stay as named illustration colours.

## Rules

- Orange buttons carry navy text (5.6:1). Orange text on white uses `#B84A06`.
- Barlow for headlines, IBM Plex Sans for text, IBM Plex Sans Arabic for Arabic. Fonts are hosted with the site.
- One 12° lean per layout.
- Logical CSS only (`margin-inline`, `inset-inline`), so Arabic needs no separate stylesheet. Linting refuses `left` and `right`.
- Part numbers, phones, emails and prices are always left to right.
- Touch targets are 44 px at least.

## Components (Phase 02)

Button, Input, Textarea, Select, Dropdown, Card, Dialog, Drawer, Table, Tabs, Badge, Tooltip, Toast, Skeleton, Empty, Error, Pagination, Media picker, Confirm. Each is shown in Arabic and English in one internal gallery, which the visual tests use.
