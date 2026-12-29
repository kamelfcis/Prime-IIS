# Discovery

Checked on 2026-12-29 against the files in `C:\Users\kamel\Downloads\PrimeIIS`. No original file was changed.

## Inventory

| Folder | Contents | Use in the product |
|---|---|---|
| `Final-Logo` | Logo G. SVG and PNG: horizontal, vertical, symbol, wordmark, in 5 colourways (20 SVG, 20 PNG). Favicon set (9). 3D file and render | Website, dashboard, documents, app icons |
| `Design-Tokens` | `tokens.json`, `tokens.css`, `globals.css` (Tailwind v4 and shadcn/ui), `dashboard-tokens.json/.css`, 2 PNG boards | Source of the `design-system` package |
| `Business-Cards` | 3-page print PDF, 96 x 61 mm with 3 mm bleed, plus 3 PNG previews | Visual reference for card export |
| `Company-Profile` | English and Arabic PDF, A4, 16 pages each, fonts embedded | Seed content and visual reference |
| `Website` | Homepages A, B and C in English and Arabic, as HTML and PNG. 50 shared assets | Visual reference for the templates |
| `Dashboard` | One HTML file, 11 screens, stores data in one browser | Visual and workflow reference |
| `QR` | Client's Linktree QR, SVG and PNG | Business cards, profile |
| `PRIME-IIS-Logo-Concepts`, logo exploration PDF | Earlier concepts A to G | Not used. Must not be uploaded |

## Website templates

All three are homepages only. Every navigation link is an anchor on the same page.

| | A, Corporate Precision | B, Industrial Cinematic | C, Engineering Technology |
|---|---|---|---|
| Headline | The right electrical part for your line | Every part of the machine, supplied or repaired | Control the speed. Keep the line running. |
| First screen | Part-number field and motor picture | 24-frame motor take-apart with 5 hotspots | Drive frequency slider (30 Hz gives 900 rpm) |
| Only in this template | Two service columns with pictures | Statement section, five hotspot texts | "To quote it, we need" lists, services table, four-step process |
| Background | Light | Dark | Light, panel layout |

Shared by all: 4 product categories, 4 brands with the no-partnership notice, 5 on-request services, quotation form, company profile request, contact details, footer.

**What this means:** the templates do not hold identical text. Business facts can be shared, but each template needs its own headline and a few template-only texts. See [TEMPLATE_ENGINE](TEMPLATE_ENGINE.md).

## Dashboard prototype against the specification

| Area | In the prototype | Missing |
|---|---|---|
| Overview | New requests, quotations waiting, services, cards | Profile requests, media, activity, active template |
| Requests | List, detail, status, turn into quotation | Notes, assignment, email reply, history |
| Company profile requests | Mixed into Requests. "Approve" only changes a label | Separate queue, reject, delivery, email status |
| Quotations | Items, discount, VAT, terms, PDF, WhatsApp text | Duplicate, email, history, locked issued copy, exact money arithmetic |
| Services, products, brands | Add, edit, delete, reorder, hide, pictures | Draft state, specifications, individual products |
| Website text | Headline, 4 sections, order, visibility | Contact, header and footer, SEO, drafts. The preview looks like A only |
| Pictures | Upload, replace, delete, picker | Search by type, progress, alt text, usage check |
| Business cards | Edit, duplicate, print PDF, PNG | Photos, digital card pages, per-person QR |
| Company profile | Edit text and pictures, reorder, hide, PDF | Versions, approval, private storage |
| Settings | Company details, quotation defaults, backup | Users, SEO defaults, email references |
| Not present at all | | Sign-in, users and roles, templates page, audit log, collapsed sidebar |

The missing screens have no approved design. They will be built from the dashboard tokens and shown for approval in the phase that adds them.

## Missing business information

| # | Item | Needed by |
|---|---|---|
| M1 | Company phone, emails and address (placeholders in every file) | 11 |
| M2 | **Answered: Systems.** Full name: "Prime Intelligent Industrial **Systems**" in the logo, "**System**" in the Linktree bio | 06 |
| M3 | Client approval of the mission, vision, repair steps and service texts. They were drafted, not supplied | 08 |
| M4 | Employee names, titles, phones and emails, in both languages | 09 |
| M5 | **VAT answered: 14%, editable.** Still open: currencies, rounding, payment terms, conditions, number format. The prototype assumes 14% VAT and `PIIS-2026-001` | 09 |
| M6 | Privacy policy text. The footer links to a page that does not exist | 08 |
| M7 | Who can approve what: list of dashboard users and their roles | 04 |
| M8 | Whether individual products are wanted, or categories only | 08 |
| M9 | Whether services, categories and brands need their own pages. Only homepages are designed | 06 |
| M10 | **Domain is ours.** Still to check: whether a site or mailboxes already run on it | 11 |

## Inconsistencies in the source files

1. **Token names clash.** In `globals.css`, `--accent` is light grey and `--muted` is a background. In `dashboard-tokens.css`, `--accent` is orange and `--muted` is text. Resolved in [DESIGN_SYSTEM](DESIGN_SYSTEM.md).
2. **LinkedIn** points to a personal profile (`/in/`), not a company page.
3. **Linktree WhatsApp links** have no country code (`wa.me/01003575885`). The design files use the right number.
4. **The card QR** opens Linktree. The specification asks for a QR per employee card. See decision D-12.
5. **Company Profile PDFs** still contain placeholders, so they cannot be sent to customers yet.
