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

Sections are drawn in the order that the template's settings hold. Hidden sections, and lists without entries, disappear together with the links to them.

## Switching

1. **Preview** creates a signed link that is valid for 30 minutes. The dashboard shows it in a frame as wide as a phone, tablet or desktop. It changes nothing, and it is marked `noindex`.
2. **Activate** asks for confirmation. The API takes the last published content, draws every page in the new template and stores the pages in a new folder. If anything fails here, nothing has changed.
3. One database transaction sets the active template and adds the history row and the audit entry. It is refused if someone else changed the website in the meantime.
4. The pointer file then names the new folder. Visitors get it within 30 seconds. If this step fails, it is repeated until it works, and the dashboard says that the website is still updating.
5. **Go back** does the same with the template from the history.

Content tables are not touched in any step. Addresses and SEO data belong to the content, so they stay the same.

At every start, the API compares the pointer with the database. This also draws the pages again after a new website build, and makes the first publication of a new installation.

| Code | Does |
|---|---|
| `apps/api/src/modules/site/website.ts` | Publishing, switching, repair, status |
| `apps/web/src/server/render.tsx` | Draws the pages. Built into `apps/web/dist-render`, which `WEBSITE_DIR` names |
| `apps/web/edge/site-server.ts` | Answers visitors. Used by the Pages Function and by `vite preview` |

During development nothing is drawn: the website reads the same published content from the API.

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
