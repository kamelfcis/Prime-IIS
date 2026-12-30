# Database

The schema is in `packages/database/src/schema`, and the SQL that creates it in `packages/database/migrations`. It has 34 tables and 14 triggers. The same rules are tested on a local file and on a real Turso database ([results](TEST_REPORT.md)).

## Commands

| Command | Does |
|---|---|
| `pnpm db setup` | Prepares the local database: migrations, base data and samples |
| `pnpm db status` | Shows missing migrations |
| `pnpm db migrate` | Applies them |
| `pnpm db seed` | Adds roles, settings and the approved catalogue. Never overwrites edits |
| `pnpm db samples` | Adds invented customers. Refuses a remote database |
| `pnpm db transfer` | Compares content with `TARGET_DATABASE_URL`. Writes only with `--apply` |

`pnpm db` alone shows this list. Every command uses `DATABASE_URL` and `DATABASE_AUTH_TOKEN`, or the local file `apps/api/data/primeiis.db`.

**Changing the schema:** edit the schema files, run `pnpm --filter @prime/database generate --name what_changed`, read the new SQL, then `pnpm db migrate`. Never edit a migration that has already run somewhere.

## Tables

| Group | Tables |
|---|---|
| Identity | `roles`, `permissions`, `role_permissions`, `admin_users`, `sessions`, `login_attempts` |
| Settings | `company_settings`, `website_settings`, `social_links`, `seo_settings` |
| Website | `website_template_configs`, `template_activations`, `content_sections`, `content_translations`, `published_snapshots` |
| Catalogue | `services`, `product_categories`, `products`, `equipment_brands` |
| Media | `media_assets`, `media_usages` |
| Customers | `inquiries`, `inquiry_notes`, `profile_requests`, `profile_versions`, `document_links` |
| People | `employees`, `business_cards` |
| Quotations | `quotations`, `quotation_items`, `quotation_status_history`, `document_sequences` |
| Operations | `email_messages`, `audit_logs` |

Every entity in section 5 of the specification has a table.

## Rules

- **Ids** are ULIDs. **Times** are UTC milliseconds. Cairo time is used only for display and document dates.
- **Money** is stored in whole minor units (piastres, cents). Rates are basis points, so 14% is `1400`. Quantities are thousandths, so 1.5 is `1500`. Calculations use BigInt.
- **Rounding:** each line is rounded half up, then discount and tax are each calculated once from the total. The client's accountant must confirm this (M5).
- **Languages:** fixed fields have `_en` and `_ar` columns, so a missing translation is easy to see. Free website text uses `content_translations`.
- **Template texts:** `website_template_configs.presentation` holds the headlines and pictures of one template in both languages. The API checks its shape and uses the approved texts if it is damaged. Pictures named there have rows in `media_usages`, so they cannot be deleted by mistake.
- **Publishing:** editing changes drafts. Publishing saves the whole public content as one `published_snapshots` row. The website reads only that.
- **Deletion:** catalogue, media and employees are soft-deleted. A deleted service frees its address for a new one. Issued quotations cannot be deleted, replaced or reopened.
- **Emails** keep only what a person wrote, in `payload`. Everything else is read when the email is sent.
- **Issued quotations** are locked by triggers. The full document is stored as a snapshot, with its PDF. A change means a new revision linked to the old one.
- **Numbers** come from `document_sequences` inside the issuing transaction, so two people cannot get the same one.
- **Audit log** entries cannot be changed or deleted through the application. Someone with direct database access can still remove the triggers.
- **Brand logos** can only be saved with a reference to written permission.

## Local and production

`DATABASE_URL` selects the database. Local paths start at the repository folder, whatever folder a command runs in.

| | Local file | Turso |
|---|---|---|
| Migrations | Applied when the API starts | Only by `pnpm db migrate` |
| API starts with missing migrations | Not possible | No, it stops and names them |
| Token | None | Required |
| Allowed in production | No | Yes |

The API also refuses a database that does not enforce foreign keys. Turso does enforce them: this was tested, also inside and after transactions.

The two databases never synchronise. `pnpm db transfer` moves approved content:

1. Prepare a new target first: run `pnpm db migrate` with `DATABASE_URL` and `DATABASE_AUTH_TOKEN` set to the target. Then set them back to the source.
2. Put the target in `TARGET_DATABASE_URL` and `TARGET_DATABASE_AUTH_TOKEN`.
3. Run it without options and read the report.
4. Run it with `--apply`. All changes happen together or not at all.

It adds and updates, and never deletes. If someone edited a row in the target later than in the source, it stops, unless you add `--overwrite-newer`. Users, sessions, customers, quotations, employees and logs never move. Picture files move separately in Phase 05.

## Base data

Four roles with 12 permissions, company settings, social links, three templates, nine services, four categories and four brands. The texts come from the approved designs and wait for the client's confirmation (M3). Unknown phone, email and address stay empty instead of holding placeholders.
