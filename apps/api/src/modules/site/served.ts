import { publishedSnapshots, websiteSettings, type Database } from '@prime/database';
import { and, desc, eq, isNotNull, lte } from 'drizzle-orm';

/** Longer than a switch takes to reach every visitor, including a few failed attempts. */
const HANDOVER_MS = 10 * 60_000;

/**
 * The content that visitors may see right now, as text to search in. For a while after a
 * publication, some still get the one before.
 */
export async function readServedContent(db: Pick<Database, 'select'>): Promise<string> {
  const [current, before] = await db
    .select({ content: publishedSnapshots.content, at: publishedSnapshots.publishedAt })
    .from(publishedSnapshots)
    .innerJoin(websiteSettings, lte(publishedSnapshots.revision, websiteSettings.publishedRevision))
    .where(and(eq(websiteSettings.id, 1), isNotNull(websiteSettings.publishedRevision)))
    .orderBy(desc(publishedSnapshots.revision))
    .limit(2);
  const isRecent = !!current && Date.now() - current.at.getTime() < HANDOVER_MS;
  return JSON.stringify([current?.content, isRecent ? before?.content : null]);
}
