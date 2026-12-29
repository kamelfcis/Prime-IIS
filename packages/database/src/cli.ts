import { parseArgs } from 'node:util';
import { connect, DEFAULT_DATABASE_URL, type Connection, type DatabaseSettings } from './client';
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
    options: { apply: { type: 'boolean' }, 'overwrite-newer': { type: 'boolean' } },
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
  };

  const run = command ? commands[command] : undefined;
  if (!run) {
    print(HELP);
    process.exitCode = command ? 1 : 0;
    return;
  }
  await withDatabase(source, run);
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
