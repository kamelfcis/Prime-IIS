import { mediaAssets, type Database } from '@prime/database';
import { keysOf, notDeleted } from './modules/media/library';
import type { ObjectStore, Visibility } from './storage';

const DAY_MS = 24 * 60 * 60_000;

/**
 * Finds files that no picture or document uses: replaced versions and leftovers of failed uploads.
 * New ones are kept for a while, because published pages can still show them.
 */
export async function cleanStorage(
  { db, store }: { db: Database; store: ObjectStore },
  { apply = false, days = 30 }: { apply?: boolean; days?: number },
): Promise<{ visibility: Visibility; key: string }[]> {
  const rows = await db.select().from(mediaAssets).where(notDeleted);
  const used = new Set(rows.flatMap((row) => keysOf(row).map((key) => `${row.visibility} ${key}`)));
  // An empty library beside a full storage means the wrong database, not a lot of waste
  if (!used.size) throw new Error('The library is empty, so nothing is removed');
  const unused: { visibility: Visibility; key: string }[] = [];
  for (const visibility of ['public', 'private'] as const) {
    const files = await store.list(visibility);
    const old = files.filter(
      ({ key, modifiedAt }) =>
        !used.has(`${visibility} ${key}`) && modifiedAt.getTime() < Date.now() - days * DAY_MS,
    );
    unused.push(...old.map(({ key }) => ({ visibility, key })));
    if (apply)
      await store.remove(
        visibility,
        old.map(({ key }) => key),
      );
  }
  return unused;
}
