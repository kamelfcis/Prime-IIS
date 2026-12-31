import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  adminUsers,
  auditLogs,
  connect,
  loginAttempts,
  runMigrations,
  seedBase,
  sessions,
  type Connection,
} from '@prime/database';
import {
  apiErrorSchema,
  auditPageSchema,
  CLIENT_HEADER,
  meSchema,
  ROLE_KEYS,
  ROLES,
  temporaryPasswordSchema,
  usersSchema,
  type RoleKey,
} from '@prime/shared';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { createLogger } from '../src/logger';
import { createModules } from '../src/modules';
import { hashPassword } from '../src/modules/auth/passwords';
import { createStore, type ObjectStore } from '../src/storage';

const PASSWORD = 'violet kettle orbit';
const NEW_PASSWORD = 'copper lantern field';
const WEB = 'https://www.example.com';
const folder = mkdtempSync(path.join(tmpdir(), 'prime-api-'));
const emailOf = (role: string) => `${role}@example.com`;

let connection: Connection;
let passwordHash = '';
let logLines: string[] = [];

beforeAll(async () => {
  connection = await connect({ url: pathToFileURL(path.join(folder, 'api.db')).href });
  await runMigrations(connection);
  await seedBase(connection);
  passwordHash = await hashPassword(PASSWORD);
});
afterAll(() => {
  connection.close();
  try {
    rmSync(folder, { recursive: true, force: true });
  } catch {
    // Windows can still hold the file for a moment. It is in the temporary folder
  }
});
beforeEach(async () => {
  logLines = [];
  await connection.db.delete(loginAttempts);
  await connection.db.delete(adminUsers);
  await connection.db.insert(adminUsers).values(
    ROLE_KEYS.map((role) => ({
      id: `user-${role}`,
      email: emailOf(role),
      name: `Test ${role}`,
      roleId: `role-${role}`,
      passwordHash,
    })),
  );
});

function setup({ secureCookie = false } = {}) {
  const logger = createLogger('info', { write: (line) => void logLines.push(line) });
  const modules = createModules({
    db: connection.db,
    logger,
    store: createStore({ kind: 'local', folder, baseUrl: 'http://localhost' }),
    hashSecret: 'x'.repeat(32),
    secureCookie,
  });
  return { app: createApp({ config: { webOrigins: [WEB] }, logger, ...modules }), ...modules };
}

/** A browser: it keeps cookies and sends our header. */
function browser(app = setup().app, address = '203.0.113.1') {
  return request
    .agent(app)
    .set(CLIENT_HEADER, 'test')
    .set('Origin', WEB)
    .set('X-Forwarded-For', address);
}
type Browser = ReturnType<typeof browser>;

const signIn = (agent: Browser, email: string, password = PASSWORD) =>
  agent.post('/v1/auth/login').send({ email, password });
async function signedIn(role: RoleKey, app = setup().app): Promise<Browser> {
  const agent = browser(app);
  await signIn(agent, emailOf(role)).expect(204);
  return agent;
}
const errorOf = (res: { body: unknown }) => apiErrorSchema.parse(res.body).error;
const actions = async () =>
  (await connection.db.select().from(auditLogs).orderBy(auditLogs.id)).map((row) => row.action);
const attemptRows = () => connection.db.select().from(loginAttempts);

describe('signing in', () => {
  it('opens a session that knows the user and the rights', async () => {
    const agent = await signedIn('sales');
    const me = meSchema.parse((await agent.get('/v1/auth/me').expect(200)).body);
    expect(me).toMatchObject({ email: emailOf('sales'), role: 'sales', language: 'ar' });
    expect([...me.permissions].sort()).toEqual([...ROLES.sales.permissions].sort());
  });

  it('ignores letter case and spaces in the email', async () => {
    await signIn(browser(), '  Owner@Example.COM ').expect(204);
  });

  it('gives the same answer for a wrong password, an unknown email and a disabled user', async () => {
    await connection.db
      .update(adminUsers)
      .set({ status: 'disabled' })
      .where(eq(adminUsers.id, 'user-editor'));
    const answers = await Promise.all([
      signIn(browser(), emailOf('owner'), 'wrong').expect(401),
      signIn(browser(), 'nobody@example.com', 'wrong').expect(401),
      signIn(browser(), emailOf('editor')).expect(401),
    ]);
    for (const res of answers) {
      expect(errorOf(res)).toMatchObject({
        code: 'invalid_credentials',
        message: 'The email or password is wrong',
      });
      expect(res.headers['set-cookie']).toBeUndefined();
    }
  });

  it('keeps the cookie away from scripts, other sites and plain http', async () => {
    const res = await signIn(browser(setup({ secureCookie: true }).app), emailOf('owner'));
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toMatch(/^__Host-prime_session=[\w-]{43};/);
    for (const part of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/', 'Max-Age=604800']) {
      expect(cookie).toContain(part);
    }
    expect(cookie).not.toContain('Domain');
  });

  it('stores no password and no session id, and logs neither', async () => {
    const res = await signIn(browser(), emailOf('owner'));
    const token = /prime_session=([^;]+)/.exec(String(res.headers['set-cookie']))?.[1] ?? '?';
    const [user] = await connection.db
      .select()
      .from(adminUsers)
      .where(eq(adminUsers.id, 'user-owner'));
    expect(user?.passwordHash).toMatch(/^\$argon2id\$v=19\$m=65536,t=3,p=1\$/);
    const stored = JSON.stringify([
      await connection.db.select().from(sessions),
      await connection.db.select().from(auditLogs),
      await attemptRows(),
    ]);
    for (const text of [stored, logLines.join('')]) {
      expect(text).not.toContain(token);
      expect(text).not.toContain(PASSWORD);
      expect(text).not.toContain('203.0.113.1');
    }
  });

  it('replaces the old session of the same browser', async () => {
    const agent = await signedIn('owner');
    await signIn(agent, emailOf('owner')).expect(204);
    expect(await connection.db.select().from(sessions)).toHaveLength(1);
  });
});

it('closes a sign-in when the password was replaced at the same moment', async () => {
  // Stands for a reset that lands between the check of the password and the new session
  await connection.client.execute(
    "create trigger test_reset after insert on sessions begin update admin_users set password_hash = 'new' where id = new.user_id; end",
  );
  try {
    const res = await signIn(browser(), emailOf('owner')).expect(401);
    expect(res.headers['set-cookie']).toBeUndefined();
  } finally {
    await connection.client.execute('drop trigger test_reset');
  }
  expect(await connection.db.select().from(sessions)).toHaveLength(0);
});

/** Twenty passwords are meant to take long, above all on Windows. */
const SLOW = { timeout: 30_000 };

describe('attempt limits', () => {
  it('stops after five wrong passwords, even with the right one', async () => {
    const { app } = setup();
    for (let i = 0; i < 5; i += 1) {
      await signIn(browser(app, `203.0.113.${i}`), emailOf('owner'), 'wrong').expect(401);
    }
    const res = await signIn(browser(app), emailOf('owner')).expect(429);
    expect(errorOf(res).code).toBe('too_many_attempts');
    expect(errorOf(res).retryAfterSeconds).toBeGreaterThan(14 * 60);
    expect(errorOf(res).retryAfterSeconds).toBeLessThanOrEqual(15 * 60);
    expect(res.headers['retry-after']).toBe(String(errorOf(res).retryAfterSeconds));
    // Another user is not affected
    await signIn(browser(app), emailOf('sales')).expect(204);
    expect(await actions()).toContain('auth.login_limited');
  });

  it('cannot be passed by sending everything at once', async () => {
    const { app } = setup();
    const answers = await Promise.all(
      Array.from({ length: 15 }, () => signIn(browser(app), emailOf('owner'), 'wrong')),
    );
    expect(answers.filter((res) => res.status === 401).length).toBeLessThanOrEqual(5);
    expect(answers.every((res) => [401, 429].includes(res.status))).toBe(true);
  });

  it('limits one address that tries many accounts', SLOW, async () => {
    const { app } = setup();
    for (let i = 0; i < 20; i += 1) {
      await signIn(browser(app), `someone${i}@example.com`, 'wrong').expect(401);
    }
    await signIn(browser(app), emailOf('owner')).expect(429);
    await signIn(browser(app, '198.51.100.9'), emailOf('owner')).expect(204);
  });

  it('does not believe an address that the visitor made up', SLOW, async () => {
    const { app } = setup();
    for (let i = 0; i < 20; i += 1) {
      // The tunnel adds the real address at the end
      const agent = browser(app, `10.0.0.${i}, 203.0.113.50`);
      await signIn(agent, `someone${i}@example.com`, 'wrong').expect(401);
    }
    await signIn(browser(app, '10.9.9.9, 203.0.113.50'), 'last@example.com', 'wrong').expect(429);
  });

  it('forgets failures after a success and after 15 minutes', async () => {
    const { app } = setup();
    const wrong = () => signIn(browser(app), emailOf('owner'), 'wrong');
    for (let i = 0; i < 4; i += 1) await wrong().expect(401);
    await signIn(browser(app), emailOf('owner')).expect(204);
    for (let i = 0; i < 5; i += 1) await wrong().expect(401);
    await wrong().expect(429);
    await connection.db
      .update(loginAttempts)
      .set({ createdAt: new Date(Date.now() - 15 * 60_000 - 1000) });
    await signIn(browser(app), emailOf('owner')).expect(204);
  });
});

describe('sessions', () => {
  const expectSignedOut = async (agent: Browser) =>
    expect(errorOf(await agent.get('/v1/auth/me').expect(401)).code).toBe('unauthenticated');

  it('ends on the server when the user signs out', async () => {
    const agent = await signedIn('owner');
    const res = await agent.post('/v1/auth/logout').expect(204);
    expect(String(res.headers['set-cookie'])).toContain('Expires=Thu, 01 Jan 1970');
    expect(await connection.db.select().from(sessions)).toHaveLength(0);
    await expectSignedOut(agent);
  });

  it.each([
    ['12 idle hours', { lastSeenAt: new Date(Date.now() - 12 * 3_600_000 - 1000) }],
    ['its last day', { expiresAt: new Date(Date.now() - 1000) }],
  ])('ends after %s', async (_name, change) => {
    const agent = await signedIn('owner');
    await connection.db.update(sessions).set(change);
    await expectSignedOut(agent);
  });

  it('stays open while it is used', async () => {
    const agent = await signedIn('owner');
    const hourAgo = new Date(Date.now() - 3_600_000);
    await connection.db.update(sessions).set({ lastSeenAt: hourAgo });
    await agent.get('/v1/auth/me').expect(200);
    const [session] = await connection.db.select().from(sessions);
    expect(session?.lastSeenAt.getTime()).toBeGreaterThan(hourAgo.getTime());
  });

  it('does not accept an invented cookie', async () => {
    const agent = browser();
    await agent.get('/v1/auth/me').set('Cookie', 'prime_session=invented').expect(401);
  });

  it('remembers language and sidebar', async () => {
    const agent = await signedIn('owner');
    await agent.patch('/v1/auth/me').send({ language: 'en' }).expect(200);
    await agent.patch('/v1/auth/me').send({ sidebar: 'collapsed' }).expect(200);
    const { body } = await agent.get('/v1/auth/me');
    expect(body).toMatchObject({ language: 'en', sidebar: 'collapsed' });
    expect(body).not.toHaveProperty('sessionHash');
  });
});

describe('changing the own password', () => {
  const change = (agent: Browser, currentPassword: string, newPassword: string) =>
    agent.post('/v1/auth/password').send({ currentPassword, newPassword });

  it('works, and ends the sessions on other devices', async () => {
    const { app } = setup();
    const agent = await signedIn('owner', app);
    const other = await signedIn('owner', app);
    await change(agent, PASSWORD, NEW_PASSWORD).expect(204);
    await agent.get('/v1/auth/me').expect(200);
    await other.get('/v1/auth/me').expect(401);
    await signIn(browser(app), emailOf('owner')).expect(401);
    await signIn(browser(app), emailOf('owner'), NEW_PASSWORD).expect(204);
  });

  it.each([
    [PASSWORD, 'short', { newPassword: 'too_short' }],
    [PASSWORD, 'password12345', { newPassword: 'too_common' }],
    [PASSWORD, PASSWORD, { newPassword: 'same' }],
    ['wrong', NEW_PASSWORD, { currentPassword: 'wrong' }],
  ])('refuses %s to %s', async (current, next, fields) => {
    const agent = await signedIn('owner');
    const res = await change(agent, current, next).expect(422);
    expect(errorOf(res).fields).toEqual(fields);
  });

  it('cannot be used to guess the current password', async () => {
    const agent = await signedIn('owner');
    for (let i = 0; i < 5; i += 1) await change(agent, 'wrong', NEW_PASSWORD).expect(422);
    await change(agent, PASSWORD, NEW_PASSWORD).expect(429);
  });
});

describe('permissions', () => {
  const { routes } = setupRoutes();
  const closed = routes.filter(({ access }) => access !== 'public');

  function setupRoutes() {
    // Only the list, nothing is called
    return createModules({
      db: null as unknown as Connection['db'],
      store: null as unknown as ObjectStore,
      logger: createLogger('silent'),
      hashSecret: 'x',
      secureCookie: false,
    });
  }
  const call = (agent: Browser, { method, path: to }: (typeof routes)[number]) =>
    agent[method](`/v1${to.replace(':id', 'missing')}`);

  it('keeps the list of public routes short', () => {
    const open = routes.filter(({ access }) => access === 'public');
    expect(open.map(({ method, path: to }) => `${method} ${to}`)).toEqual([
      'post /auth/login',
      'get /site',
      // Needs a signed link
      'get /site/preview',
      // The form on the website, with a limit per address
      'post /inquiries',
      // What the QR code on a business card opens
      'get /cards/:slug',
      // Each document needs its own secret key
      'post /profile-requests',
      'post /documents/open/:token',
    ]);
  });

  it.each(closed.map((item) => [`${item.method} ${item.path}`, item] as const))(
    '%s refuses visitors',
    async (_name, item) => {
      expect(errorOf(await call(browser(), item).expect(401)).code).toBe('unauthenticated');
    },
  );

  it.each(ROLE_KEYS)('%s reaches only what the role allows', async (role) => {
    const agent = await signedIn(role);
    const allowed: readonly string[] = ROLES[role].permissions;
    for (const item of closed.filter(({ access }) => access !== 'account')) {
      const res = await call(agent, item);
      const expected = allowed.includes(item.access);
      expect(res.status === 403, `${role}: ${item.method} ${item.path}`).toBe(!expected);
    }
  });

  it('takes a right away at once, in an open session', async () => {
    const agent = await signedIn('owner');
    await agent.get('/v1/users').expect(200);
    await connection.db
      .update(adminUsers)
      .set({ roleId: 'role-sales' })
      .where(eq(adminUsers.id, 'user-owner'));
    await agent.get('/v1/users').expect(403);
  });
});

describe('managing users', () => {
  const NEW_USER = { email: 'Mona@Example.com', name: 'Mona Samir', role: 'sales' };

  it('creates a user who must choose a new password first', async () => {
    const { app } = setup();
    const owner = await signedIn('owner', app);
    const created = await owner.post('/v1/users').send(NEW_USER).expect(201);
    const { user, temporaryPassword } = temporaryPasswordSchema.parse(created.body);
    expect(created.headers['cache-control']).toBe('no-store');
    expect(user).toMatchObject({ email: 'mona@example.com', mustChangePassword: true });

    const mona = browser(app);
    await signIn(mona, 'mona@example.com', temporaryPassword).expect(204);
    await connection.db
      .update(adminUsers)
      .set({ roleId: 'role-owner' })
      .where(eq(adminUsers.id, user.id));
    const blocked = await mona.get('/v1/users').expect(403);
    expect(errorOf(blocked).code).toBe('password_change_required');
    await mona
      .post('/v1/auth/password')
      .send({ currentPassword: temporaryPassword, newPassword: NEW_PASSWORD })
      .expect(204);
    await mona.get('/v1/users').expect(200);
    expect(logLines.join('')).not.toContain(temporaryPassword);
  });

  it('never sends password hashes', async () => {
    const res = await (await signedIn('owner')).get('/v1/users').expect(200);
    expect(usersSchema.parse(res.body).users).toHaveLength(ROLE_KEYS.length);
    expect(res.text).not.toMatch(/argon2|hash/i);
  });

  it('refuses a second account for one email', async () => {
    const owner = await signedIn('owner');
    const res = await owner.post('/v1/users').send({ ...NEW_USER, email: 'OWNER@example.com' });
    expect(res.status).toBe(409);
    expect(errorOf(res).fields).toEqual({ email: 'taken' });
  });

  it('disabling a user ends the open session', async () => {
    const { app } = setup();
    const owner = await signedIn('owner', app);
    const sales = await signedIn('sales', app);
    // Two protections, each on its own: the status is checked, and the session is deleted
    const status = (value: 'active' | 'disabled') =>
      connection.db
        .update(adminUsers)
        .set({ status: value })
        .where(eq(adminUsers.id, 'user-sales'));
    await status('disabled');
    await sales.get('/v1/auth/me').expect(401);
    await status('active');
    await sales.get('/v1/auth/me').expect(200);
    await owner.patch('/v1/users/user-sales').send({ status: 'disabled' }).expect(200);
    expect(await connection.db.select().from(sessions)).toHaveLength(1);
    await sales.get('/v1/auth/me').expect(401);
    await signIn(browser(app), emailOf('sales')).expect(401);
  });

  it('resetting a password ends the session and lifts the limit', async () => {
    const { app } = setup();
    const owner = await signedIn('owner', app);
    const sales = await signedIn('sales', app);
    for (let i = 0; i < 5; i += 1) await signIn(browser(app), emailOf('sales'), 'wrong');
    const res = await owner.post('/v1/users/user-sales/password').expect(200);
    await sales.get('/v1/auth/me').expect(401);
    const { temporaryPassword } = temporaryPasswordSchema.parse(res.body);
    await signIn(browser(app), emailOf('sales'), temporaryPassword).expect(204);
  });

  it('does not let owners lock themselves out', async () => {
    const owner = await signedIn('owner');
    await owner.patch('/v1/users/user-owner').send({ role: 'sales' }).expect(409);
    await owner.patch('/v1/users/user-owner').send({ status: 'disabled' }).expect(409);
    await owner.post('/v1/users/user-owner/password').expect(409);
    await owner.patch('/v1/users/user-owner').send({ name: 'New name' }).expect(200);
    await owner.patch('/v1/users/missing').send({ name: 'New name' }).expect(404);
  });
});

describe('audit log', () => {
  it('tells who did what, newest first, page by page', async () => {
    const owner = await signedIn('owner');
    await owner.patch('/v1/users/user-sales').send({ role: 'editor', name: 'Test sales' });
    const read = async (query: string) =>
      auditPageSchema.parse((await owner.get(`/v1/audit?${query}`).expect(200)).body);

    const first = await read('limit=1');
    expect(first.entries[0]).toMatchObject({
      action: 'user.updated',
      actorName: 'Test owner',
      summary: emailOf('sales'),
      changes: { role: { from: 'sales', to: 'editor' } },
    });
    const second = await read(`limit=1&before=${first.next}`);
    expect(second.entries[0]?.action).toBe('auth.login');
    const filtered = await read('action=user.updated');
    expect(filtered.entries.every((entry) => entry.action === 'user.updated')).toBe(true);
    await owner.get('/v1/audit?action=anything').expect(422);
  });

  it('is not filled by strangers who invent emails', async () => {
    const before = (await actions()).length;
    await signIn(browser(), 'invented@example.com', 'wrong').expect(401);
    expect(await actions()).toHaveLength(before);
  });

  it('does not store a change without its audit entry', async () => {
    const owner = await signedIn('owner');
    await connection.client.execute(
      "create trigger test_refuse before insert on audit_logs begin select raise(abort, 'full'); end",
    );
    try {
      await owner.patch('/v1/users/user-sales').send({ name: 'Changed' }).expect(500);
      await owner.post('/v1/users/user-sales/password').expect(500);
    } finally {
      await connection.client.execute('drop trigger test_refuse');
    }
    // The database error lists every value it was given. The log must not
    expect(logLines.join('')).toContain('Failed query');
    expect(logLines.join('')).toContain('full');
    expect(logLines.join('')).not.toMatch(/argon2|sales@example\.com|Changed/);
    const [sales] = await connection.db
      .select()
      .from(adminUsers)
      .where(eq(adminUsers.id, 'user-sales'));
    expect(sales).toMatchObject({ name: 'Test sales', passwordHash });
  });
});
