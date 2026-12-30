import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  companySettings,
  mediaAssets,
  mediaUsages,
  productCategories,
  services,
  websiteTemplateConfigs,
  type Database,
} from '@prime/database';
import type { PrivateFolder, PublicFolder } from '@prime/shared';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import approved from './approved-assets.json';
import {
  baseOf,
  createLibrary,
  keysOf,
  prepareOriginal,
  preparePicture,
} from './modules/media/library';
import { checksum } from './modules/media/pictures';
import type { ObjectStore } from './storage';

export type ApprovedAsset = {
  id: string;
  /** Below the folder with the approved designs. */
  path: string;
  folder: string;
  /** Pictures get several sizes. Logos, icons and PDFs stay as they are. */
  as: string;
  altEn: string;
  altAr: string;
  sha256: string;
  /** Rows that show it, as "table.column:id". They are filled only while they are empty. */
  usedBy?: string[];
};
export const APPROVED_ASSETS: ApprovedAsset[] = approved;

const TYPES: Record<string, string> = {
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
};

type Result =
  | 'new'
  | 'uploaded'
  | 'same'
  | 'files restored'
  | 'files missing'
  | 'changed in the dashboard, left alone'
  | 'deleted in the dashboard, left alone'
  | 'missing'
  | 'not the approved file';
export type ImportLine = { path: string; result: Result; bytes: number; key: string };
export const isProblem = ({ result }: ImportLine) =>
  result === 'missing' || result === 'not the approved file';

type Link = (db: Database, rowId: string, mediaId: string, assetId: string) => Promise<unknown>;
const LINKS: Record<string, Link> = {
  'company_settings.logo_media_id': (db, _id, logoMediaId) =>
    db.update(companySettings).set({ logoMediaId }).where(isNull(companySettings.logoMediaId)),
  'company_settings.logo_reversed_media_id': (db, _id, logoReversedMediaId) =>
    db
      .update(companySettings)
      .set({ logoReversedMediaId })
      .where(isNull(companySettings.logoReversedMediaId)),
  // The template names its pictures inside a text, so the use is noted beside it
  'website_template_configs.presentation': async (db, templateId, mediaId, assetId) => {
    if (mediaId !== assetId) {
      const { presentation } = websiteTemplateConfigs;
      await db
        .update(websiteTemplateConfigs)
        .set({ presentation: sql`replace(${presentation}, ${`"${assetId}"`}, ${`"${mediaId}"`})` })
        .where(eq(sql`${websiteTemplateConfigs.templateId}`, templateId));
    }
    const template = await db.query.websiteTemplateConfigs.findFirst({
      where: eq(sql`${websiteTemplateConfigs.templateId}`, templateId),
    });
    // The template may show another picture by now
    if (!JSON.stringify(template?.presentation ?? {}).includes(`"${mediaId}"`)) return;
    await db
      .insert(mediaUsages)
      .values({
        mediaId,
        entityType: 'website_template_configs',
        entityId: templateId,
        field: 'pictures',
      })
      .onConflictDoNothing();
  },
  'product_categories.media_id': (db, id, mediaId) =>
    db
      .update(productCategories)
      .set({ mediaId })
      .where(and(eq(productCategories.id, id), isNull(productCategories.mediaId))),
  'services.media_id': (db, id, mediaId) =>
    db
      .update(services)
      .set({ mediaId })
      .where(and(eq(services.id, id), isNull(services.mediaId))),
};

/**
 * Puts the approved logos, pictures and documents into the library. It only reads the originals,
 * takes only files from the list with the approved content, and can run again at any time.
 */
export async function importAssets(
  { db, store }: { db: Database; store: ObjectStore },
  {
    source,
    apply = false,
    assets = APPROVED_ASSETS,
  }: { source: string; apply?: boolean; assets?: ApprovedAsset[] },
): Promise<ImportLine[]> {
  const library = createLibrary({ db, store });
  const lines: ImportLine[] = [];

  for (const asset of assets) {
    const file = path.join(source, asset.path);
    const line = (result: Result, bytes = 0, key = '') =>
      void lines.push({ path: asset.path, result, bytes, key });
    const bytes = await readFile(file).catch(() => null);
    if (!bytes) {
      line('missing');
      continue;
    }
    if (checksum(bytes) !== asset.sha256) {
      line('not the approved file', bytes.length);
      continue;
    }
    const filename = path.basename(asset.path);
    const contentType = TYPES[path.extname(asset.path).toLowerCase()] ?? '';
    const prepare = async (base: string) =>
      asset.as === 'picture'
        ? preparePicture(bytes, base)
        : prepareOriginal(bytes, base, { filename, contentType });

    // Someone may have uploaded the same file by hand, and it then has another id
    const known =
      (await db.query.mediaAssets.findFirst({ where: eq(mediaAssets.id, asset.id) })) ??
      (await db.query.mediaAssets.findFirst({
        where: eq(mediaAssets.sha256, asset.sha256),
        orderBy: desc(mediaAssets.createdAt),
      }));
    let mediaId = known?.id ?? asset.id;
    if (known?.deletedAt) {
      line('deleted in the dashboard, left alone', bytes.length);
      continue;
    } else if (known && known.sha256 !== asset.sha256) {
      line('changed in the dashboard, left alone', bytes.length, known.objectKey);
    } else if (known) {
      const present = await Promise.all(
        keysOf(known).map((key) => store.exists(known.visibility, key)),
      );
      const complete = present.every(Boolean);
      if (!complete && apply) {
        for (const item of (await prepare(baseOf(known))).files)
          await store.put(known.visibility, item);
      }
      line(
        complete ? 'same' : apply ? 'files restored' : 'files missing',
        bytes.length,
        known.objectKey,
      );
    } else if (apply) {
      const { row, reused } = await library.add(
        {
          id: asset.id,
          bytes,
          filename,
          folder: asset.folder as PublicFolder | PrivateFolder,
          altAr: asset.altAr,
          altEn: asset.altEn,
        },
        prepare,
        async () => {},
      );
      mediaId = row.id;
      line(reused ? 'same' : 'uploaded', bytes.length, row.objectKey);
    } else {
      line('new', bytes.length);
    }

    if (!apply) continue;
    for (const use of asset.usedBy ?? []) {
      const [column = '', id = ''] = use.split(':');
      const link = LINKS[column];
      if (!link) throw new Error(`Unknown place in the list: ${use}`);
      await link(db, id, mediaId, asset.id);
    }
    // Proves that reading was all we did
    if (checksum(await readFile(file)) !== asset.sha256) {
      throw new Error(`The original changed while it was read: ${asset.path}`);
    }
  }
  return lines;
}
