import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { connect, errorLine, pendingMigrations } from '@prime/database';
import { cleanStorage } from './clean-storage';
import { loadConfig } from './config';
import {
  APPROVED_ASSETS,
  importAssets,
  isProblem,
  type ApprovedAsset,
  type ImportLine,
} from './import-assets';
import { createStore } from './storage';

const HELP = `pnpm media <command>   (on the server: node dist/media.js <command>)

  import --source <folder>   Compare the approved logos, pictures and documents with the library
         --apply             Upload what is missing
         --list <file>       Use another list of files. For tests
         --report <file>     Also write the result to a file
  clean                      List stored files that nothing uses
         --days <number>     Keep files that are newer than this. 30 by default
         --apply             Delete them

The storage is R2 when the R2 settings exist, and a folder on this computer otherwise.
`;
const print = (line: string) => void process.stdout.write(`${line}\n`);

function report(lines: ImportLine[], applied: boolean): string {
  const counts = new Map<string, number>();
  for (const { result } of lines) counts.set(result, (counts.get(result) ?? 0) + 1);
  return [
    ...lines.map(({ path, result, bytes, key }) =>
      [result, path, `${Math.ceil(bytes / 1024)} KB`, key].filter(Boolean).join(' | '),
    ),
    '',
    ...[...counts].map(([result, total]) => `${result}: ${total}`),
    applied ? 'The originals were only read' : 'Nothing was uploaded. Add --apply to upload',
  ].join('\n');
}

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      source: { type: 'string' },
      apply: { type: 'boolean', default: false },
      list: { type: 'string' },
      report: { type: 'string' },
      days: { type: 'string', default: '30' },
    },
  });
  const command = positionals[0] ?? '';
  const days = Number(values.days);
  if (!['import', 'clean'].includes(command) || (command === 'import' && !values.source)) {
    print(HELP);
    process.exitCode = 1;
    return;
  }
  if (!Number.isInteger(days) || days < 1) throw new Error('--days must be 1 or more');

  const config = loadConfig(process.env);
  const connection = await connect(config.database);
  try {
    if ((await pendingMigrations(connection)).length) {
      throw new Error('Prepare the database first: pnpm db migrate, pnpm db seed');
    }
    const store = createStore(config.storage);
    await store.check();
    const place = { db: connection.db, store };
    if (command === 'import') {
      const assets = values.list
        ? (JSON.parse(await readFile(values.list, 'utf8')) as ApprovedAsset[])
        : APPROVED_ASSETS;
      const source = values.source ?? '';
      const lines = await importAssets(place, { source, apply: values.apply, assets });
      const text = report(lines, values.apply);
      print(text);
      if (values.report) await writeFile(values.report, `${text}\n`);
      if (lines.some(isProblem)) process.exitCode = 1;
    } else {
      const unused = await cleanStorage(place, { apply: values.apply, days });
      for (const { visibility, key } of unused) print(`${visibility} ${key}`);
      print(`${unused.length} files ${values.apply ? 'deleted' : 'would be deleted. Add --apply'}`);
    }
  } finally {
    connection.close();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${errorLine(error)}\n`);
  process.exitCode = 1;
});
