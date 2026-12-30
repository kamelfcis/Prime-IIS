# Storage

## Buckets

| Bucket | Access | Holds |
|---|---|---|
| `primeiis-public` | `assets.primeiis.com` | `branding/ website/ services/ products/ brands/ employees/` |
| `primeiis-private` | API only | `quotations/ company-profiles/ business-cards/ documents/` |
| `primeiis-site` | Pages Function only | Rendered website pages |

All three exist. The same three with `-staging` follow in Phase 11. Public and private files are in separate buckets, so a wrong key or setting cannot expose a quotation. The website's Pages Function has no access to the private bucket.

`R2_BUCKET_NAME` from the specification becomes `R2_PUBLIC_BUCKET`, `R2_PRIVATE_BUCKET` and `R2_SITE_BUCKET`. The access key is limited to these buckets.

Other projects' buckets in the same Cloudflare account are not touched.

**During development** no key is needed: without the R2 settings, files go to `apps/api/data/storage` and the API serves them. Production refuses to start without R2.

## The website bucket

```
current.json                          {"version":"12-b-1803795…-8a3fa5a0"}
v/12-b-1803795…-8a3fa5a0/ar/index.html
v/12-b-1803795…-8a3fa5a0/ar/404.html
v/12-b-1803795…-8a3fa5a0/en/…
```

The name holds a running number, the template, the content and the website build. All pages are stored before `current.json` changes, so visitors never see half a version. The last 5 versions stay.

## What the owner sets up once

1. In Cloudflare, open R2, then *Manage API tokens*, and create a token with **Object Read & Write** for `primeiis-public`, `primeiis-private` and `primeiis-site` only.
2. Open `primeiis-public`, then *Settings*. Until the domain is connected, turn on the *Public development URL*. At launch, `assets.primeiis.com` takes its place. `primeiis-private` never gets a public address.
3. In the GitHub repository, add these secrets: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` and `R2_PUBLIC_BASE_URL` (the public address, without a slash at the end). The R2 workflow then tests the real buckets.

## Upload

1. Browser sends the file to the API, which checks session and permission.
2. Size limit: 15 MB for pictures, 25 MB for PDF.
3. The type is read from the file's bytes, not its name. Allowed: JPEG, PNG, WebP, AVIF, PDF.
4. Pictures are decoded and saved again, which removes location data and hidden content. Sizes: 480, 960, 1600 and 2400 px wide, WebP, never enlarged, plus a thumbnail.
5. Pictures of more than 100 million pixels are refused, because a small file can hide one that fills the memory. Two are converted at a time.
6. Same content uploaded twice is found by its SHA-256 and reused.
7. Key: `services/<media id>/<random>/<width>.webp`. Every save gets a new key, so files can be cached for a year, and a failed save or the clean-up never removes files of another save.
8. The database row is written after storage succeeds. If it fails, the files are removed again.

**SVG uploads are refused in the dashboard**, because an SVG can carry scripts. Approved logo SVGs enter through the migration script.

## Replace and delete

Every table that points to a picture is searched, found from the schema itself, so a new table cannot be forgotten. `media_usages` holds the uses inside longer texts. Deleting a used picture is refused, with a list of the places.

Replacing keeps the picture's id, so every place shows the new one. The old files stay, because a published page may still show them. `pnpm media clean` lists files that nothing uses and are older than 30 days, and `--apply` deletes them. It refuses to run with an empty library, which means the wrong database. It runs by hand until Phase 11 decides on a schedule.

## Private files

The API checks permission, then returns a signed link valid for 5 minutes, and writes that into the audit log. The right depends on the folder: company profiles, quotations, business cards or other documents. Customers who were approved for the company profile will get a link with a random token in Phase 09: valid for 7 days, 5 downloads, and it can be cancelled.

## Migration of approved files

```
pnpm media import --source "C:\path\to\PrimeIIS"            shows the plan
pnpm media import --source "C:\path\to\PrimeIIS" --apply    uploads what is missing
```

The list in `apps/api/src/approved-assets.json` names 66 files with their checksums, taken from the owner's own folder. A file with other content is refused. Running it again uploads nothing new, restores files that got lost, and leaves alone what someone changed or deleted in the dashboard. It also fills the company logos, the four product categories and three services, as the approved designs show them, but only where no picture is set.

| Included | Not included |
|---|---|
| `Final-Logo`: 20 SVG, 2 PNG for email, 9 icons | `PRIME-IIS-Logo-Concepts`, the logo exploration PDF, the other PNG copies |
| `Website/assets`: 8 pictures and 24 motor frames | HTML, screenshots, `.blend` files |
| `QR/primeiis.svg` | Prototype dashboard, card template |
| Company profile PDFs, private, as drafts | |

Originals are only read. The script compares their checksums before and after.
