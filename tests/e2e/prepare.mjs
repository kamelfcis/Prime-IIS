// Makes a fresh database with one owner, using the same commands as on the server.
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';

const [file, storage, email, password] = process.argv.slice(2);
for (const end of ['', '-shm', '-wal']) rmSync(`${file}${end}`, { force: true });
rmSync(storage, { recursive: true, force: true });

function run(command, input) {
  const { status } = spawnSync(command, {
    shell: true,
    input,
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  if (status !== 0) process.exit(status ?? 1);
}
run('pnpm db setup', '');
run(`node apps/api/dist/owner.js create --email ${email} --name "Test Owner"`, `${password}\n`);
