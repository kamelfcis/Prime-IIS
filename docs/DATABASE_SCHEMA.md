# Database

Draft SQL: [schema/schema-draft.sql](schema/schema-draft.sql). It has 34 tables, 21 indexes and 6 triggers. It was applied to a local libSQL database, and 27 checks of valid and invalid writes passed ([results](evidence/schema-check.txt)). It has not run on Turso.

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
- **Publishing:** editing changes drafts. Publishing saves the whole public content as one `published_snapshots` row. The website reads only that.
- **Deletion:** catalogue, media and employees are soft-deleted. Issued quotations cannot be deleted.
- **Issued quotations** are locked by triggers. The full document is stored as a snapshot, with its PDF. A change means a new revision linked to the old one.
- **Numbers** come from `document_sequences` inside the issuing transaction, so two people cannot get the same one.
- **Audit log** entries cannot be changed or deleted through the application. Someone with direct database access can still remove the triggers.
- **Brand logos** can only be saved with a reference to written permission.

## Local and production

`DATABASE_URL` selects the database. Local paths are resolved from the repository root, not the current folder. Migrations are SQL files in the repository, applied by one command, and recorded in a table.

**To check on Turso in Phase 03:** foreign keys are on by default in the local client, but Turso's documentation says enforcement is off by default for its database. The connection code will switch them on, and an integration test will confirm that a bad reference is refused.

Local and production data never synchronise. Approved local content moves through an export and import command with a test-run mode. It covers content and media only, not users, sessions or customers.

`drizzle-orm` 0.45 is the stable release; 1.0 is still a release candidate. We start with the stable one.
