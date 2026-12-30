import { documentSequences, type Database } from '@prime/database';
import { sql } from 'drizzle-orm';

/**
 * A page of the website. The address in the settings may be a page itself, such as /en, so only
 * its beginning counts.
 */
export const onWebsite = (website: string | null | undefined, path: string): string =>
  new URL(path, website ?? 'https://www.primeiis.com').href;

/** Today in Cairo, as YYYY-MM-DD, whatever the time zone of the server. */
export const todayInCairo = (now = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(now);

/** The next number of a kind, such as PIIS-2026-001. Belongs in the transaction that uses it. */
export async function nextReference(
  db: Pick<Database, 'insert'>,
  kind: 'quotation' | 'inquiry',
): Promise<string> {
  const year = Number(todayInCairo().slice(0, 4));
  const [row] = await db
    .insert(documentSequences)
    .values({ kind, year, lastValue: 1 })
    .onConflictDoUpdate({
      target: [documentSequences.kind, documentSequences.year],
      set: { lastValue: sql`${documentSequences.lastValue} + 1` },
    })
    .returning();
  if (!row) throw new Error('No number was given out');
  const prefix = kind === 'quotation' ? 'PIIS' : 'REQ';
  return `${prefix}-${year}-${String(row.lastValue).padStart(3, '0')}`;
}

/** "%" and "_" are ordinary characters for the person who searches. */
export const searchPattern = (text: string) => `%${text.replace(/[\\%_]/g, '\\$&')}%`;
