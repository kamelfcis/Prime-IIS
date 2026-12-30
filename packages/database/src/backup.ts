import { mkdir, readdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Client, InStatement, Transaction } from '@libsql/client';
import { connect, type Connection } from './client';

/** Rows of these stay behind: after a restore, everybody signs in again. */
const WITHOUT_ROWS = new Set(['sessions', 'login_attempts']);
/** Keeps one answer and one statement small. */
const PAGE = 200;
/** Any tool that opens SQLite files can read a copy. */
const FILE_NAME = /^prime-iis-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z\.db$/;

type Reader = Pick<Client | Transaction, 'execute'>;
type Part = { type: string; name: string; sql: string };
export type CopyLine = { table: string; rows: number };

const quoted = (name: string) => `"${name.replaceAll('"', '""')}"`;

async function partsOf(database: Reader): Promise<Part[]> {
  const { rows } = await database.execute(
    `select type, name, sql from sqlite_master
     where sql is not null and name not like 'sqlite_%' and name not like 'libsql_%'
     order by rowid`,
  );
  return rows.map((row) => ({
    type: String(row.type),
    name: String(row.name),
    sql: String(row.sql),
  }));
}

/** Parents before children, because the database refuses a row whose parent is missing. */
async function inOrder(database: Reader, tables: string[]): Promise<string[]> {
  const parents = new Map<string, string[]>();
  for (const table of tables) {
    const { rows } = await database.execute(`pragma foreign_key_list(${quoted(table)})`);
    parents.set(
      table,
      rows.map((row) => String(row.table)).filter((parent) => parent !== table),
    );
  }
  const done: string[] = [];
  while (done.length < tables.length) {
    const next = tables.filter(
      (table) => !done.includes(table) && parents.get(table)?.every((name) => done.includes(name)),
    );
    if (!next.length) throw new Error('Some tables refer to each other in a circle');
    done.push(...next);
  }
  return done;
}

async function countRows(database: Reader, table: string): Promise<number> {
  const { rows } = await database.execute(`select count(*) from ${quoted(table)}`);
  return Number(rows[0]?.[0]);
}

/**
 * Copies a whole database: tables, rows, indexes and locks. The target must be empty, so a
 * restore can never mix with other data. Everything is written in one transaction.
 */
export async function copyDatabase(source: Connection, target: Connection): Promise<CopyLine[]> {
  if ((await partsOf(target.client)).length) {
    throw new Error('The target database is not empty, so nothing was written');
  }
  // One view of the source, even while people keep working
  const from = await source.client.transaction('read');
  const lines: CopyLine[] = [];
  try {
    const parts = await partsOf(from);
    const tables = parts.filter((part) => part.type === 'table');
    if (!tables.length) throw new Error('The source database is empty');
    const names = await inOrder(
      from,
      tables.map((table) => table.name),
    );
    const to = await target.client.transaction('write');
    try {
      await to.batch(names.map((name) => tables.find((table) => table.name === name)?.sql ?? ''));
      for (const table of names) {
        const line = { table, rows: 0 };
        lines.push(line);
        if (WITHOUT_ROWS.has(table)) continue;
        // In the order of writing, so a revision comes after its original
        for (let last = -1; ;) {
          const { columns, rows } = await from.execute({
            sql: `select rowid as "_row", * from ${quoted(table)} where rowid > ? order by rowid limit ${PAGE}`,
            args: [last],
          });
          if (!rows.length) break;
          const fields = columns.slice(1);
          const sql = `insert into ${quoted(table)} (${fields.map(quoted).join(', ')})
                       values (${fields.map(() => '?').join(', ')})`;
          await to.batch(
            rows.map((row): InStatement => ({
              sql,
              args: fields.map((_, at) => row[at + 1] ?? null),
            })),
          );
          line.rows += rows.length;
          last = Number(rows.at(-1)?.[0]);
        }
        if ((await countRows(to, table)) !== line.rows) throw new Error(`${table} is incomplete`);
      }
      // Last, because the locks refuse the lines of an issued quotation
      await to.batch(parts.filter((part) => part.type !== 'table').map((part) => part.sql));
      const { rows: broken } = await to.execute('pragma foreign_key_check');
      if (broken.length) throw new Error(`The copy has ${broken.length} broken references`);
      await to.commit();
    } finally {
      to.close();
    }
  } finally {
    from.close();
  }
  return lines;
}

/** Writes a dated copy into a folder and keeps the newest ones. Returns its path. */
export async function backupDatabase(
  source: Connection,
  folder: string,
  { keep = 30, now = new Date() } = {},
): Promise<{ file: string; lines: CopyLine[]; removed: string[] }> {
  await mkdir(folder, { recursive: true });
  const name = `prime-iis-${now.toISOString().slice(0, 19).replaceAll(':', '-')}Z.db`;
  const file = path.join(folder, name);
  // Only a finished copy gets the real name
  const unfinished = `${file}.part`;
  const clean = () =>
    Promise.all(['', '-wal', '-shm'].map((end) => rm(`${unfinished}${end}`, { force: true })));
  await clean();
  const target = await connect({ url: pathToFileURL(unfinished).href });
  let lines: CopyLine[];
  try {
    lines = await copyDatabase(source, target);
    const { rows } = await target.client.execute('pragma integrity_check');
    if (rows[0]?.[0] !== 'ok') throw new Error('The copy is damaged');
    // One single file, without a second one beside it
    await target.client.execute('pragma journal_mode = delete');
  } catch (error) {
    target.close();
    await clean().catch(() => {});
    throw error;
  }
  target.close();
  await rename(unfinished, file);

  const old = (await readdir(folder)).filter((entry) => FILE_NAME.test(entry)).sort();
  const removed = old.slice(0, Math.max(0, old.length - keep));
  for (const entry of removed) await rm(path.join(folder, entry), { force: true });
  return { file, lines, removed };
}
