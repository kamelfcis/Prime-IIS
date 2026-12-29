import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/libsql/migrator';
import type { Connection } from './client';

/** Beside the source here, and beside the bundle in a release. */
function migrationsFolder(): string {
  const candidates = ['../migrations', './migrations'].map((folder) =>
    fileURLToPath(new URL(folder, import.meta.url)),
  );
  const found = candidates.find((folder) => existsSync(path.join(folder, 'meta/_journal.json')));
  if (!found) throw new Error('The migrations folder is missing');
  return found;
}

export async function runMigrations({ db, client }: Connection): Promise<void> {
  await migrate(db, { migrationsFolder: migrationsFolder() });
  const { rows } = await client.execute('PRAGMA foreign_key_check');
  if (rows.length) throw new Error(`Migrations left ${rows.length} broken references`);
}

/** Names of the migrations that this database still needs. */
export async function pendingMigrations({ client }: Connection): Promise<string[]> {
  const journal = JSON.parse(
    readFileSync(path.join(migrationsFolder(), 'meta/_journal.json'), 'utf8'),
  ) as { entries: { tag: string; when: number }[] };
  const { rows: tables } = await client.execute(
    "select 1 from sqlite_master where name = '__drizzle_migrations'",
  );
  if (!tables.length) return journal.entries.map((entry) => entry.tag);
  const { rows } = await client.execute('select max(created_at) from __drizzle_migrations');
  const last = Number(rows[0]?.[0] ?? 0);
  return journal.entries.filter((entry) => entry.when > last).map((entry) => entry.tag);
}
