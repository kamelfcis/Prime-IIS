// After a failed comparison of pictures, writes the differing pictures into the log as small
// WebP files in base64, for readers who cannot download the report.
import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const sharp = createRequire(new URL('../apps/api/package.json', import.meta.url))('sharp');
const folder = 'test-results';
const files = readdirSync(folder, { recursive: true })
  .map(String)
  .filter((file) => /-(actual|diff)\.png$/.test(file) && !/retry/.test(file));
for (const file of files.slice(0, 8)) {
  const picture = await sharp(path.join(folder, file))
    .resize({ width: 1000, withoutEnlargement: true })
    .webp({ quality: 45 })
    .toBuffer();
  console.log(`PICTURE ${path.basename(file)} ${picture.toString('base64')}`);
}
