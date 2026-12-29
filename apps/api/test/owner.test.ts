import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { adminUsers, connect, runMigrations, seedBase } from '@prime/database';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { verifyPassword } from '../src/modules/auth/passwords';

const folder = mkdtempSync(path.join(tmpdir(), 'prime-owner-'));
const url = pathToFileURL(path.join(folder, 'owner.db')).href;
const apiFolder = fileURLToPath(new URL('..', import.meta.url));

/** Runs the real command, with the password through standard input. */
function owner(args: string[], password: string) {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/owner.ts', ...args], {
    cwd: apiFolder,
    input: `${password}\n`,
    encoding: 'utf8',
    env: { ...process.env, DATABASE_URL: url, NODE_ENV: 'test' },
  });
  expect(result.stdout + result.stderr).not.toContain(password);
  return { code: result.status, output: result.stdout + result.stderr };
}
const create = ['create', '--email', 'Owner@Example.com', '--name', 'Test Owner'];

beforeAll(async () => {
  const connection = await connect({ url });
  await runMigrations(connection);
  await seedBase(connection);
  connection.close();
});
afterAll(() => {
  try {
    rmSync(folder, { recursive: true, force: true });
  } catch {
    // Windows can still hold the file for a moment. It is in the temporary folder
  }
});

it('creates one owner, refuses a second, and can give a new password', async () => {
  expect(owner(create, 'password12345')).toMatchObject({ code: 1 });
  expect(owner(create, 'violet kettle orbit')).toMatchObject({ code: 0 });
  expect(owner(create, 'violet kettle orbit').output).toContain('already an owner');
  expect(owner(['reset', '--email', 'owner@example.com'], 'copper lantern field').code).toBe(0);
  expect(owner(['reset', '--email', 'other@example.com'], 'copper lantern field').code).toBe(1);

  const connection = await connect({ url });
  const users = await connection.db.select().from(adminUsers);
  connection.close();
  expect(users).toHaveLength(1);
  expect(users[0]).toMatchObject({ email: 'owner@example.com', mustChangePassword: false });
  expect(await verifyPassword(users[0]?.passwordHash, 'copper lantern field')).toBe(true);
}, 60_000);
