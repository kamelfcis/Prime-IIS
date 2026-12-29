import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { parseArgs } from 'node:util';
import {
  adminUsers,
  auditLogs,
  connect,
  errorLine,
  pendingMigrations,
  roles,
  sessions,
  type Database,
} from '@prime/database';
import { emailSchema, passwordProblem } from '@prime/shared';
import { and, eq, sql } from 'drizzle-orm';
import { loadConfig } from './config';
import { hashPassword } from './modules/auth/passwords';

const HELP = `pnpm owner <command>   (on the server: node dist/owner.js <command>)

  create --email <email> --name "<name>"   Make the first owner
  reset  --email <email>                   Give an owner a new password and end the sessions

The password is asked for and never shown. A script can send it through standard input.
`;
const print = (line: string) => void process.stdout.write(`${line}\n`);

/** Never an argument: other users of the computer can see those, and the shell keeps them. */
async function askPassword(): Promise<string> {
  const terminal = process.stdin.isTTY;
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const reader = createInterface({ input: process.stdin, output: silent, terminal });
  const lines = reader[Symbol.asyncIterator]();
  const ask = async (label: string) => {
    if (terminal) process.stdout.write(label);
    const { value } = await lines.next();
    if (terminal) print('');
    return typeof value === 'string' ? value : '';
  };
  try {
    const password = await ask('Password, at least 12 characters: ');
    if (terminal && (await ask('Again: ')) !== password) {
      throw new Error('The two passwords are different');
    }
    return password;
  } finally {
    reader.close();
  }
}

async function readPasswordHash(person: { email: string; name: string }): Promise<string> {
  const password = await askPassword();
  const problem = passwordProblem(password, person);
  if (problem) throw new Error(`This password may not be used: ${problem.replace('_', ' ')}`);
  return hashPassword(password);
}

const activeOwner = and(eq(adminUsers.roleId, 'role-owner'), eq(adminUsers.status, 'active'));

async function create(db: Database, email: string, name: string): Promise<void> {
  const exists = async () => db.query.adminUsers.findFirst({ where: activeOwner });
  const refuse = 'There is already an owner. They can add users in the dashboard';
  if (await exists()) throw new Error(refuse);
  const passwordHash = await readPasswordHash({ email, name });
  await db.transaction(async (tx) => {
    if (await tx.query.adminUsers.findFirst({ where: activeOwner })) throw new Error(refuse);
    const [user] = await tx
      .insert(adminUsers)
      .values({ email, name, passwordHash, roleId: 'role-owner' })
      .returning();
    await tx.insert(auditLogs).values({
      action: 'user.created',
      summary: email,
      entityType: 'admin_users',
      entityId: user?.id ?? null,
      changes: { role: 'owner', by: 'server command' },
    });
  });
  print(`${email} can sign in now`);
}

async function reset(db: Database, email: string): Promise<void> {
  const user = await db.query.adminUsers.findFirst({
    where: and(eq(sql`lower(${adminUsers.email})`, email), activeOwner),
  });
  if (!user) throw new Error('No active owner has this email');
  const passwordHash = await readPasswordHash(user);
  await db.batch([
    db
      .update(adminUsers)
      .set({ passwordHash, mustChangePassword: false })
      .where(eq(adminUsers.id, user.id)),
    db.delete(sessions).where(eq(sessions.userId, user.id)),
    db.insert(auditLogs).values({
      action: 'user.password_reset',
      summary: email,
      entityType: 'admin_users',
      entityId: user.id,
      changes: { by: 'server command' },
    }),
  ]);
  print(`${email} has a new password`);
}

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { email: { type: 'string' }, name: { type: 'string' } },
  });
  const command = positionals[0];
  const name = values.name?.trim();
  if (!['create', 'reset'].includes(command ?? '') || !values.email) {
    print(HELP);
    process.exitCode = 1;
    return;
  }
  const email = emailSchema.safeParse(values.email);
  if (!email.success) throw new Error('This is not an email address');
  if (command === 'create' && !name) throw new Error('Add --name "<name>"');

  const connection = await connect(loadConfig(process.env).database);
  try {
    const pending = await pendingMigrations(connection);
    const ready =
      !pending.length &&
      (await connection.db.query.roles.findFirst({ where: eq(roles.id, 'role-owner') }));
    if (!ready) throw new Error('Prepare the database first: pnpm db migrate, pnpm db seed');
    if (command === 'create') await create(connection.db, email.data, name ?? '');
    else await reset(connection.db, email.data);
  } finally {
    connection.close();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${errorLine(error)}\n`);
  process.exitCode = 1;
});
