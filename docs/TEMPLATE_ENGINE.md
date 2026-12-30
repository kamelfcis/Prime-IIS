# Template engine

One website application, three presentation layers, one set of content.

## Contract

```ts
// apps/web/src/templates/registry.ts
const TEMPLATES: Record<'a' | 'b' | 'c', { tone: 'light' | 'dark'; Home: ComponentType }>
```

The shape of the content, `siteSnapshotSchema`, and the texts of each template, `presentationSchemas`, are in `packages/shared/src/site.ts`. The approved texts are in `packages/database/src/site-content.ts`.

- `registry.ts` is the only list of templates. The database allows `a`, `b` and `c`, and nothing else.
- Templates receive a `SiteSnapshot` and never call the API themselves.
- Each template is a separate bundle, so visitors download only the active one.
- An unknown setting falls back to `a`, damaged texts fall back to the approved ones, and both write an error to the log.
- A new template needs an id in `TEMPLATE_IDS`, its texts and its line in `siteSnapshotSchema` (`packages/shared/src/site.ts`), a row in `TEMPLATE_ROWS`, a migration that extends the check `ck_template_id`, one component and one line in the registry.

## What is shared and what is not

| Shared content, one copy | Per-template presentation |
|---|---|
| Company details, services, categories, products, brands, pictures, social links, SEO, section visibility | Section order, headline and intro, first-screen picture, B's hotspots and motor frames, C's slider labels and process steps |

The approved designs use three different headlines, so forcing one headline would break the approved look. Changing a service changes it in all three; changing B's headline changes only B.

The `support` section is the list of services on request in A and B, and the steps of a request in C, whose table already lists those services.

Until Phase 07, signed-in people with the right to activate can open `/en?template=b` or `/ar?template=c`.

## Switching

1. Admin opens Appearance, Website templates.
2. **Preview** creates a signed link that expires in 30 minutes. It shows the chosen template, language and width, is marked `noindex`, and changes nothing publicly.
3. **Activate** asks for confirmation, then renders the published content in the new template into a new version folder.
4. If every page renders, one database transaction updates the active template, adds a history row and an audit entry. The public pointer then moves. If rendering fails, the public site stays as it was.
5. **Restore previous** does the same with the template from the history.

If the pointer cannot be moved after the transaction, a job repeats that step until the public site matches the database.

Content tables are not touched in any step. Addresses and SEO data belong to the content, so they stay the same.

## Tests

| Test | Phase |
|---|---|
| Registry rejects unknown ids and falls back safely | 06 |
| All three render the same services, brands and contact details, in both languages | 06 |
| Screenshots compared with the approved PNGs at 1440 px | 06 |
| A → B → C → A; content checksum is the same before and after | 07 |
| Activation survives an API restart | 07 |
| Public site does not change during preview | 07 |
| Editor without permission gets 403 | 07 |
| Failed render leaves the old site online | 07 |
