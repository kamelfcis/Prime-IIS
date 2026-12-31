import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createClient, type Client } from '@libsql/client';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
import * as schema from './schema/index';

/** Relative to the repository folder. */
export const DEFAULT_DATABASE_URL = 'file:./apps/api/data/primeiis.db';

export type Database = LibSQLDatabase<typeof schema>;
export type DatabaseSettings = { url: string; authToken?: string | undefined };
export type Connection = {
  db: Database;
  client: Client;
  /** True for a file on this machine, false for Turso. */
  isLocal: boolean;
  close: () => void;
};

/** The repository folder, found from this file and not from the folder a command runs in. */
export function repositoryRoot(): string {
  const start = path.dirname(fileURLToPath(import.meta.url));
  for (let folder = start; ; folder = path.dirname(folder)) {
    if (existsSync(path.join(folder, 'pnpm-workspace.yaml'))) return folder;
    if (folder === path.dirname(folder)) return start;
  }
}

/** A database that is gone after closing it. */
export const MEMORY = 'file::memory:';

/** Turns "file:./apps/api/data/primeiis.db" into the full address of that file. */
export function resolveDatabaseUrl(url: string): string {
  if (!url.startsWith('file:') || url.startsWith('file://') || url === MEMORY) return url;
  const file = path.resolve(repositoryRoot(), url.slice('file:'.length));
  mkdirSync(path.dirname(file), { recursive: true });
  return pathToFileURL(file).href;
}

export async function connect({ url, authToken }: DatabaseSettings): Promise<Connection> {
  const isLocal = url.startsWith('file:');
  // An option in the address could switch encryption off and send the token in the open
  if (!isLocal && !/^libsql:\/\/[^/?#]+$/.test(url)) {
    throw new Error('A remote database address must look like libsql://name.turso.io');
  }
  const client = createClient({
    url: resolveDatabaseUrl(url),
    ...(authToken ? { authToken } : {}),
    intMode: 'number',
  });
  try {
    if (isLocal) {
      await client.execute('PRAGMA journal_mode = WAL');
      await client.execute('PRAGMA foreign_keys = ON');
    }
    await requireForeignKeys(client);
  } catch (error) {
    client.close();
    throw error;
  }
  return { db: drizzle(client, { schema }), client, isLocal, close: () => client.close() };
}

/** Without this, a database that ignores references would accept broken data in silence. */
async function requireForeignKeys(client: Client): Promise<void> {
  const { rows } = await client.execute('PRAGMA foreign_keys');
  if (Number(rows[0]?.[0]) !== 1) {
    throw new Error('This database does not enforce foreign keys, so it cannot be used');
  }
}
