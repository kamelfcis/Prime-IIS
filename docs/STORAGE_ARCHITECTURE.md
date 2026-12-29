# Storage

## Buckets

| Bucket | Access | Holds |
|---|---|---|
| `primeiis-public` | `assets.primeiis.com` | `branding/ website/ services/ products/ brands/ employees/` |
| `primeiis-private` | API only | `quotations/ company-profiles/ business-cards/ documents/` |
| `primeiis-site` | Pages Function only | Rendered website pages |

The same three exist with `-staging`. Public and private files are in separate buckets, so a wrong key or setting cannot expose a quotation. The website's Pages Function has no access to the private bucket.

`R2_BUCKET_NAME` from the specification becomes `R2_PUBLIC_BUCKET`, `R2_PRIVATE_BUCKET` and `R2_SITE_BUCKET`. The access key is limited to these buckets.

None of these buckets exists yet. They will be created in Phase 05, after approval. Other projects' buckets in the same Cloudflare account are not touched.

## Upload

1. Browser sends the file to the API, which checks session and permission.
2. Size limit: 15 MB for pictures, 25 MB for PDF.
3. The type is read from the file's bytes, not its name. Allowed: JPEG, PNG, WebP, AVIF, PDF.
4. Pictures are decoded and saved again, which removes location data and hidden content. Sizes: 480, 960, 1600 and 2400 px wide, WebP, never enlarged, plus a thumbnail.
5. Same content uploaded twice is found by its SHA-256 and reused.
6. Key: `services/<media id>/<checksum>/<width>.webp`. A changed picture gets a new key, so it can be cached for a year.
7. The database row is written after storage succeeds. A daily job removes files without a row.

**SVG uploads are refused in the dashboard**, because an SVG can carry scripts. Approved logo SVGs enter through the migration script.

## Replace and delete

`media_usages` records where each picture is used. Replacing updates all of them. Deleting a used picture is refused, with a list of the places. The foreign keys refuse it as well. Pictures in the published site or in an issued quotation count as used.

## Private files

The API checks permission, then returns a signed link valid for 5 minutes. Customers who were approved for the company profile get a link with a random token: valid for 7 days, 5 downloads, and it can be cancelled.

## Migration of approved files

`scripts/migrate-assets` reads an explicit list, checks each file, uploads it, records it, and writes a report. Running it again uploads nothing new. A test run mode shows the plan first.

| Included | Not included |
|---|---|
| `Final-Logo` SVG, PNG, favicon | `PRIME-IIS-Logo-Concepts`, the logo exploration PDF |
| `Website/assets` pictures and 24 motor frames | HTML, screenshots, `.blend` files |
| `QR/primeiis.svg` | Prototype dashboard, card template |
| Company profile PDFs, private, as drafts | |

Originals are only read. The script compares their checksums before and after.
