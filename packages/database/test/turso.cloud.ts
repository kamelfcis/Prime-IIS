import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { eq } from 'drizzle-orm';
import { expect, it } from 'vitest';
import {
  backupDatabase,
  connect,
  copyDatabase,
  runMigrations,
  seedBase,
  services,
  transferContent,
} from '../src/index';
import { databaseRules } from './rules';

// Runs only in the "Turso" workflow. It erases the database first.
const url = process.env.TURSO_TEST_URL ?? '';
const authToken = process.env.TURSO_TEST_TOKEN ?? '';

if (!new URL(url).hostname.startsWith('primeiis-test-')) {
  throw new Error('This test erases its database, so the name must be primeiis-test');
}

const connection = await connect({ url, authToken });
async function erase(): Promise<void> {
  const { rows } = await connection.client.execute(
    "select name from sqlite_master where type = 'table' and name not like 'sqlite_%' and name not like 'libsql_%' and name not like '_litestream%'",
  );
  // "migrate" switches foreign keys off for these statements only
  await connection.client.migrate(rows.map((row) => `drop table "${String(row.name)}"`));
}
await erase();

databaseRules('real Turso database', () => ({ url, authToken }));

it('moves content from a local file to Turso', async () => {
  const folder = mkdtempSync(path.join(tmpdir(), 'prime-db-'));
  const source = await connect({ url: pathToFileURL(path.join(folder, 'source.db')).href });
  const target = await connect({ url, authToken });
  try {
    await runMigrations(source);
    await seedBase(source);
    // Every service is different, which is more work for one transaction than usual
    await source.db.update(services).set({ descriptionEn: 'Moved' });
    await transferContent(source, target, { apply: true, overwriteNewer: true });
    const moved = await target.db
      .select()
      .from(services)
      .where(eq(services.descriptionEn, 'Moved'));
    expect(moved).toHaveLength(9);
  } finally {
    source.close();
    target.close();
  }
});

it('saves Turso into a file and restores it into an empty Turso database', async () => {
  const folder = mkdtempSync(path.join(tmpdir(), 'prime-db-'));
  const target = await connect({ url, authToken });
  try {
    const before = await target.db.select().from(services);
    const { file, lines } = await backupDatabase(target, folder);
    await erase();
    const saved = await connect({ url: pathToFileURL(file).href });
    expect(await copyDatabase(saved, target)).toEqual(lines);
    saved.close();
    expect(before.length).toBeGreaterThan(0);
    expect(await target.db.select().from(services)).toEqual(before);
  } finally {
    target.close();
    connection.close();
  }
}, 120_000);
