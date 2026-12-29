import { randomBytes } from 'node:crypto';
import { mediaAssets, type Database } from '@prime/database';
import {
  PUBLIC_FOLDERS,
  storedWidths,
  type MediaItem,
  type PrivateFolder,
  type PublicFolder,
} from '@prime/shared';
import { and, eq, isNull } from 'drizzle-orm';
import { ulid } from 'ulid';
import type { ObjectStore, StoredFile, Visibility } from '../../storage';
import { checksum, processPicture } from './pictures';

export type MediaRow = typeof mediaAssets.$inferSelect;
export type NewFile = {
  id?: string;
  bytes: Buffer;
  filename: string;
  folder: PublicFolder | PrivateFolder;
  altAr?: string;
  altEn?: string;
  uploadedBy?: string | null;
};
type Prepared = {
  files: StoredFile[];
  columns: Pick<
    MediaRow,
    'objectKey' | 'thumbKey' | 'mimeType' | 'sizeBytes' | 'width' | 'height' | 'sha256'
  >;
};

export const notDeleted = isNull(mediaAssets.deletedAt);
const visibilityOf = (folder: string): Visibility =>
  (PUBLIC_FOLDERS as readonly string[]).includes(folder) ? 'public' : 'private';
const folderIn = (row: Pick<MediaRow, 'objectKey'>) => row.objectKey.split('/')[0] ?? '';

/** The last part of a path, without characters that a screen or file system cannot show. */
export function cleanFilename(name: string): string {
  const last = name.split(/[\\/]/).at(-1) ?? '';
  const visible = last.replace(/[\p{Cc}\p{Cf}]/gu, '').trim();
  return visible.slice(-200) || 'picture';
}

/**
 * A new address for every save, even for the same content. A failed save or a clean-up can then
 * never remove files that belong to someone else, and caches never show an old picture.
 */
export const newBase = (folder: string, id: string) =>
  `${folder}/${id}/${randomBytes(8).toString('hex')}`;
/** Where the files of an existing row are. */
export const baseOf = ({ objectKey }: Pick<MediaRow, 'objectKey'>) =>
  objectKey.slice(0, objectKey.lastIndexOf('/'));

/** Reads, checks and converts a picture. Nothing is stored yet. */
export async function preparePicture(bytes: Buffer, base: string): Promise<Prepared> {
  const { width, height, versions, thumbnail } = await processPicture(bytes);
  const sha256 = checksum(bytes);
  const file = (name: string | number, body: Buffer): StoredFile => ({
    key: `${base}/${name}.webp`,
    body,
    contentType: 'image/webp',
  });
  const files = versions.map((version) => file(version.width, version.body));
  const largest = files.at(-1);
  if (!largest) throw new Error('The picture has no version');
  const small = file('thumb', thumbnail);
  return {
    files: [...files, small],
    columns: {
      objectKey: largest.key,
      thumbKey: small.key,
      mimeType: largest.contentType,
      sizeBytes: largest.body.length,
      width,
      height,
      sha256,
    },
  };
}

/** Keeps the file as it is. Only for files we know: approved logos and our own PDFs. */
export function prepareOriginal(
  bytes: Buffer,
  base: string,
  { filename, contentType }: { filename: string; contentType: string },
): Prepared {
  const sha256 = checksum(bytes);
  const key = `${base}/${filename.replace(/[^\w.-]/g, '-')}`;
  return {
    files: [{ key, body: bytes, contentType }],
    columns: {
      objectKey: key,
      thumbKey: null,
      mimeType: contentType,
      sizeBytes: bytes.length,
      width: null,
      height: null,
      sha256,
    },
  };
}

/** Every address that belongs to a row. */
export function keysOf(row: Pick<MediaRow, 'objectKey' | 'thumbKey' | 'width'>): string[] {
  if (!row.thumbKey) return [row.objectKey];
  const base = baseOf(row);
  return [...storedWidths(row.width ?? 0).map((width) => `${base}/${width}.webp`), row.thumbKey];
}

export function createLibrary({ db, store }: { db: Database; store: ObjectStore }) {
  /** Stores the files first and the row second. If the row fails, the files go again. */
  async function save<T>(
    visibility: Visibility,
    { files }: Prepared,
    writeRow: () => Promise<T>,
  ): Promise<T> {
    try {
      for (const file of files) await store.put(visibility, file);
      return await writeRow();
    } catch (error) {
      // A file that stays behind is only waste, and "pnpm media clean" finds it
      await store
        .remove(
          visibility,
          files.map(({ key }) => key),
        )
        .catch(() => {});
      throw error;
    }
  }
  const findSame = (sha256: string, visibility: Visibility) =>
    db.query.mediaAssets.findFirst({
      where: and(
        eq(mediaAssets.sha256, sha256),
        eq(mediaAssets.visibility, visibility),
        notDeleted,
      ),
    });

  return {
    findSame,
    save,

    /** Adds a file, or gives back the one that has the same content. */
    async add(
      { id = ulid(), bytes, filename, folder, altAr = '', altEn = '', uploadedBy = null }: NewFile,
      prepare: (base: string) => Promise<Prepared> | Prepared,
      afterwards: (tx: Pick<Database, 'insert' | 'update'>, row: MediaRow) => Promise<unknown>,
    ): Promise<{ row: MediaRow; reused: boolean }> {
      const visibility = visibilityOf(folder);
      const same = await findSame(checksum(bytes), visibility);
      if (same) return { row: same, reused: true };
      const prepared = await prepare(newBase(folder, id));
      try {
        const row = await save(visibility, prepared, () =>
          db.transaction(async (tx) => {
            const [created] = await tx
              .insert(mediaAssets)
              .values({
                ...prepared.columns,
                id,
                visibility,
                originalFilename: cleanFilename(filename),
                altAr,
                altEn,
                uploadedBy,
                processingStatus: 'ready',
              })
              .returning();
            if (!created) throw new Error('The picture was not stored');
            await afterwards(tx, created);
            return created;
          }),
        );
        return { row, reused: false };
      } catch (error) {
        // Someone uploaded the same picture at the same moment
        const winner = await findSame(prepared.columns.sha256, visibility);
        if (winner) return { row: winner, reused: true };
        throw error;
      }
    },

    present(row: MediaRow): MediaItem {
      const url = store.publicUrl(row.objectKey);
      const base = url.slice(0, url.lastIndexOf('/'));
      return {
        id: row.id,
        url,
        thumbnailUrl: row.thumbKey ? store.publicUrl(row.thumbKey) : url,
        sources: row.thumbKey
          ? storedWidths(row.width ?? 0).map((width) => ({ width, url: `${base}/${width}.webp` }))
          : [],
        filename: row.originalFilename,
        folder: folderIn(row) as PublicFolder,
        mimeType: row.mimeType,
        sizeBytes: row.sizeBytes,
        width: row.width,
        height: row.height,
        altAr: row.altAr,
        altEn: row.altEn,
        createdAt: row.createdAt.toISOString(),
      };
    },
    folderOf: folderIn,
  };
}
export type Library = ReturnType<typeof createLibrary>;
