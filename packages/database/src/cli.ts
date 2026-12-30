import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { backupDatabase, copyDatabase } from './backup';
import { connect, DEFAULT_DATABASE_URL, type Connection, type DatabaseSettings } from './client';
import { errorLine } from './errors';
import { pendingMigrations, runMigrations } from './migrate';
import { seedBase, seedSamples } from './seed';
import { transferContent } from './transfer';

const HELP = `pnpm db <command>

  status     Show which migrations are missing
  migrate    Apply missing migrations
  seed       Add roles, settings and the approved catalogue. Never overwrites edits
  samples    Add invented customers. Local database only
  setup      migrate, seed and samples in one step. Local database only
  transfer   Compare content with the database in TARGET_DATABASE_URL
             --apply            Write the changes
             --overwrite-newer  Also replace rows that are newer in the target
  backup     Write a dated copy of everything as one file
             --to <folder>      Where to
             --keep <number>    How many copies stay. 30 by default
  restore    Fill the EMPTY database in TARGET_DATABASE_URL from such a copy
             --from <file>      The copy

The database is DATABASE_URL (with DATABASE_AUTH_TOKEN), or a local file.
`;

const print = (line: string) => void process.stdout.write(`${line}\n`);

function settings(prefix: string): DatabaseSettings | null {
  const url = process.env[`${prefix}DATABASE_URL`];
  return url ? { url, authToken: process.env[`${prefix}DATABASE_AUTH_TOKEN`] } : null;
}

async function withDatabase(
  options: DatabaseSettings,
  work: (connection: Connection) => Promise<void>,
): Promise<void> {
  const connection = await connect(options);
  try {
    await work(connection);
  } finally {
    connection.close();
  }
}

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      apply: { type: 'boolean' },
      'overwrite-newer': { type: 'boolean' },
      to: { type: 'string' },
      keep: { type: 'string', default: '30' },
      from: { type: 'string' },
    },
  });
  const source = settings('') ?? { url: DEFAULT_DATABASE_URL };
  const command = positionals[0];

  const commands: Record<string, (connection: Connection) => Promise<void>> = {
    async status(connection) {
      const pending = await pendingMigrations(connection);
      print(pending.length ? `Missing: ${pending.join(', ')}` : 'Up to date');
    },
    async migrate(connection) {
      const pending = await pendingMigrations(connection);
      await runMigrations(connection);
      print(pending.length ? `Applied: ${pending.join(', ')}` : 'Already up to date');
    },
    async seed(connection) {
      await seedBase(connection);
      print('Base data is in place');
    },
    async samples(connection) {
      await seedSamples(connection);
      print('Sample data is in place');
    },
    async setup(connection) {
      if (!connection.isLocal) throw new Error('"setup" is only for a local database');
      await runMigrations(connection);
      await seedBase(connection);
      await seedSamples(connection);
      print('The local database is ready');
    },
    async transfer(connection) {
      const target = settings('TARGET_');
      if (!target) throw new Error('Set TARGET_DATABASE_URL and TARGET_DATABASE_AUTH_TOKEN');
      await withDatabase(target, async (other) => {
        const report = await transferContent(connection, other, {
          apply: values.apply ?? false,
          overwriteNewer: values['overwrite-newer'] ?? false,
        });
        for (const line of report) {
          print(
            `${line.table}: ${line.added} new, ${line.changed} changed, ${line.same} same` +
              (line.newerInTarget.length
                ? `, newer in the target: ${line.newerInTarget.join(', ')}`
                : ''),
          );
        }
        print(values.apply ? 'Written' : 'Nothing was written. Add --apply to write');
      });
    },
    async backup(connection) {
      const keep = Number(values.keep);
      if (!values.to) throw new Error('Add --to <folder>');
      if (!Number.isInteger(keep) || keep < 1) throw new Error('--keep must be 1 or more');
      const { file, lines, removed } = await backupDatabase(connection, path.resolve(values.to), {
        keep,
      });
      const rows = lines.reduce((sum, line) => sum + line.rows, 0);
      print(`${file}: ${lines.length} tables, ${rows} rows. ${removed.length} old copies removed`);
    },
    async restore(connection) {
      const target = settings('TARGET_');
      if (!target) throw new Error('Set TARGET_DATABASE_URL and TARGET_DATABASE_AUTH_TOKEN');
      await withDatabase(target, async (other) => {
        for (const { table, rows } of await copyDatabase(connection, other)) {
          print(`${table}: ${rows}`);
        }
      });
      print('Restored. Everybody has to sign in again');
    },
  };

  const run = command ? commands[command] : undefined;
  if (!run) {
    print(HELP);
    process.exitCode = command ? 1 : 0;
    return;
  }
  if (command !== 'restore') return withDatabase(source, run);
  if (!values.from || !existsSync(values.from)) throw new Error('Add --from <file>');
  await withDatabase({ url: pathToFileURL(path.resolve(values.from)).href }, run);
}

main().catch((error: unknown) => {
  process.stderr.write(`${errorLine(error)}\n`);
  process.exitCode = 1;
});
