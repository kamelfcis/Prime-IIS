import { mediaAssets } from '@prime/database';
import type { MediaItem } from '@prime/shared';
import { and, eq, inArray } from 'drizzle-orm';
import { HttpError } from '../../http/errors';
import { notDeleted, type Library } from '../media/library';
import type { Reader } from './kinds';

type Ids = readonly (string | null | undefined)[];
const usable = (ids: Ids) => [...new Set(ids.filter((id) => !!id))] as string[];

/** Pictures by id. Missing ones are left out. */
export async function readPictures(
  db: Reader,
  library: Library,
  ids: Ids,
): Promise<(id: string | null | undefined) => MediaItem | null> {
  const wanted = usable(ids);
  const rows = wanted.length
    ? await db
        .select()
        .from(mediaAssets)
        .where(
          and(inArray(mediaAssets.id, wanted), eq(mediaAssets.visibility, 'public'), notDeleted),
        )
    : [];
  const items = new Map(rows.map((row) => [row.id, library.present(row)]));
  return (id) => (id && items.get(id)) || null;
}

/** Refuses a picture that is not in the public library. Belongs in the transaction of the change. */
export async function requirePictures(
  db: Reader,
  fields: Record<string, string | null | undefined>,
): Promise<void> {
  const wanted = usable(Object.values(fields));
  if (!wanted.length) return;
  const rows = await db
    .select({ id: mediaAssets.id })
    .from(mediaAssets)
    .where(and(inArray(mediaAssets.id, wanted), eq(mediaAssets.visibility, 'public'), notDeleted));
  const known = new Set(rows.map(({ id }) => id));
  const missing = Object.entries(fields).filter(([, id]) => id && !known.has(id));
  if (missing.length) {
    throw new HttpError(
      'validation_failed',
      'A picture is not in the library any more',
      Object.fromEntries(missing.map(([field]) => [field, 'missing'])),
    );
  }
}
