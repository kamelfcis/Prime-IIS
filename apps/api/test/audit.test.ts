import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  adminUsers,
  auditLogs,
  companySettings,
  connect,
  inquiries,
  mediaAssets,
  profileRequests,
  runMigrations,
  seedBase,
  type Connection,
} from '@prime/database';
import {
  AUDIT_ACTIONS,
  CLIENT_HEADER,
  FILE_NAME_HEADER,
  LANGUAGES,
  type AuditAction,
} from '@prime/shared';
import { asc } from 'drizzle-orm';
import sharp from 'sharp';
import request, { type Response } from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { createLogger } from '../src/logger';
import { createModules } from '../src/modules';
import { hashPassword } from '../src/modules/auth/passwords';
import { SendError } from '../src/modules/emails/resend';
import { createStore } from '../src/storage';

const PASSWORD = 'violet kettle orbit';
const OWNER = { email: 'owner@example.com', password: PASSWORD };
let folder = '';
let connection: Connection;
let server: ReturnType<typeof start>;
let failNext = false;

function start() {
  const logger = createLogger('silent');
  let count = 0;
  const modules = createModules({
    db: connection.db,
    store: createStore({ kind: 'local', folder: path.join(folder, 'f'), baseUrl: 'http://x.test' }),
    renderer: {
      build: 'b',
      renderSite: async () =>
        LANGUAGES.map((language) => ({ key: `${language}/index.html`, html: 'x' })),
    },
    // Real files hold the time, so no two are the same
    printer: { print: async () => Buffer.from(`%PDF-1.7 ${(count += 1)}`), close: async () => {} },
    email: {
      settings: { allowed: null },
      send: async () => {
        if (failNext) {
          failNext = false;
          throw new SendError('provider_422', false);
        }
        return { providerId: 'p' };
      },
    },
    logger,
    hashSecret: 'x'.repeat(32),
    secureCookie: false,
  });
  const app = createApp({ config: { webOrigins: [] }, logger, ...modules });
  return { app, mailer: modules.mailer };
}

beforeAll(async () => {
  folder = mkdtempSync(path.join(tmpdir(), 'prime-audit-'));
  connection = await connect({ url: pathToFileURL(path.join(folder, 'a.db')).href });
  await runMigrations(connection);
  await seedBase(connection);
  await connection.db.update(companySettings).set({ addressEn: null, addressAr: null });
  await connection.db.insert(adminUsers).values({
    id: 'owner',
    email: OWNER.email,
    name: 'Owner',
    roleId: 'role-owner',
    passwordHash: await hashPassword(PASSWORD),
  });
  server = start();
});
afterAll(() => {
  connection.close();
  try {
    rmSync(folder, { recursive: true, force: true });
  } catch {
    // Windows can still hold the file for a moment. It is in the temporary folder
  }
});

const readLog = () =>
  connection.db.select().from(auditLogs).orderBy(asc(auditLogs.createdAt), asc(auditLogs.id));

it('writes exactly one entry for everything that a person changes', async () => {
  const agent = request.agent(server.app).set(CLIENT_HEADER, 'test');
  const seen = new Set<string>();
  /** Does one thing and compares what the log got from it. */
  async function step(expected: AuditAction | null, work: () => PromiseLike<Response>) {
    const before = (await readLog()).length;
    const answer = await work();
    expect(answer.status, `${expected}: ${JSON.stringify(answer.body)}`).toBeLessThan(
      expected === 'auth.login_failed' ? 402 : 400,
    );
    const added = (await readLog()).slice(before);
    expect(added.map(({ action }) => action)).toEqual(expected ? [expected] : []);
    for (const entry of added) {
      seen.add(entry.action);
      // A failed sign-in has nobody behind it
      if (!/^auth\.login_/.test(entry.action)) expect(entry.actorId, entry.action).toBe('owner');
      expect(JSON.stringify(entry)).not.toContain(PASSWORD);
    }
    return answer.body;
  }
  const post = (address: string, body: object = {}) => agent.post(`/v1${address}`).send(body);
  const put = (address: string, body: object) => agent.put(`/v1${address}`).send(body);
  const patch = (address: string, body: object) => agent.patch(`/v1${address}`).send(body);
  const remove = (address: string) => agent.delete(`/v1${address}`);
  const get = async (address: string) => (await agent.get(`/v1${address}`).expect(200)).body;

  // Signing in
  await step('auth.login_failed', () => post('/auth/login', { ...OWNER, password: 'wrong one' }));
  await step('auth.login', () => post('/auth/login', OWNER));

  // Users
  const { user } = await step('user.created', () =>
    post('/users', { email: 'new@example.com', name: 'New', role: 'sales' }),
  );
  await step('user.updated', () => patch(`/users/${user.id}`, { role: 'editor' }));
  await step('user.password_reset', () => post(`/users/${user.id}/password`));
  await step(null, () => patch('/auth/me', { language: 'en' }));

  // Pictures
  const picture = (color: string) =>
    sharp({ create: { width: 60, height: 40, channels: 3, background: color } })
      .png()
      .toBuffer();
  const [red, blue] = await Promise.all([picture('red'), picture('blue')]);
  const upload = (method: 'post' | 'put', address: string, bytes: Buffer) =>
    agent[method](`/v1${address}`)
      .set('Content-Type', 'image/png')
      .set(FILE_NAME_HEADER, 'a.png')
      .send(bytes);
  const { item } = await step('media.uploaded', () =>
    upload('post', '/media?folder=services', red),
  );
  await step('media.updated', () => patch(`/media/${item.id}`, { altAr: 'ص', altEn: 'x' }));
  await step('media.replaced', () => upload('put', `/media/${item.id}/file`, blue));
  await step('media.deleted', () => remove(`/media/${item.id}`));

  // Content and the website
  const brand = { name: 'Sample', noteAr: '', noteEn: '', mediaId: null };
  const created = await step('content.created', () => post('/content/brands', brand));
  const at = `/content/brands/${created.id}`;
  const saved = await step('content.updated', () =>
    put(at, { ...created.values, name: 'Other', seenAt: created.updatedAt }),
  );
  expect(saved.id).toBe(created.id);
  await step('content.updated', () => post(`${at}/move`, { direction: 'up' }));
  await step('content.deleted', () => remove(at));
  const company = await get('/settings/company');
  await step('settings.updated', () =>
    put('/settings/company', {
      ...company.values,
      phone: '+201000000000',
      seenAt: company.updatedAt,
    }),
  );
  await step('website.published', () => post('/website/publish'));
  await step('template.activated', () =>
    post('/website/activate', { template: 'b', current: 'a' }),
  );
  await step('template.restored', () => post('/website/restore', { current: 'b' }));

  // Employees
  const person = {
    nameAr: 'اسم',
    nameEn: 'Sample Person',
    titleAr: '',
    titleEn: '',
    phone: null,
    whatsapp: null,
    email: null,
    mediaId: null,
    isPublic: false,
  };
  const employee = await step('employee.created', () => post('/employees', person));
  await step('employee.updated', () =>
    put(`/employees/${employee.id}`, { ...person, isPublic: true, seenAt: employee.updatedAt }),
  );
  await step('document.opened', () => post(`/employees/${employee.id}/pdf`));
  await step('employee.deleted', () => remove(`/employees/${employee.id}`));

  // The company profile and who asked for it
  const unwanted = await step('profile.created', () => post('/profiles', { language: 'en' }));
  await step('profile.deleted', () => remove(`/profiles/${unwanted.id}`));
  const versions: string[] = [];
  const store = createStore({ kind: 'local', folder: path.join(folder, 'f'), baseUrl: '' });
  for (let count = 0; count < 2; count += 1) {
    const draft = await step('profile.created', () => post('/profiles', { language: 'en' }));
    for (const { pictures } of count ? [] : draft.pages) {
      for (const { approvedId } of pictures) {
        const key = `website/${approvedId}/1.webp`;
        await store.put('public', { key, body: blue, contentType: 'image/webp' });
        await connection.db
          .insert(mediaAssets)
          .values({
            id: approvedId,
            visibility: 'public',
            objectKey: key,
            originalFilename: 'x.webp',
            mimeType: 'image/webp',
            sizeBytes: 1,
            sha256: approvedId.padEnd(64, '0'),
          })
          .onConflictDoNothing();
      }
    }
    const changed = await step('profile.updated', () =>
      put(`/profiles/${draft.id}`, { content: draft.content, seenAt: draft.updatedAt }),
    );
    await step('profile.approved', () =>
      post(`/profiles/${draft.id}/approve`, { seenAt: changed.updatedAt }),
    );
    versions.push(draft.id);
  }
  await step('profile.activated', () => post(`/profiles/${versions[0]}/activate`));
  for (const email of ['a@example.com', 'b@example.com']) {
    await step(null, () => post('/profile-requests', { email, language: 'en' }));
  }
  const asked = await connection.db.select().from(profileRequests);
  await step('profile_request.approved', () => post(`/profile-requests/${asked[0]?.id}/approve`));
  await step('profile_request.link', () => post(`/profile-requests/${asked[0]?.id}/link`));
  await step('profile_request.rejected', () =>
    post(`/profile-requests/${asked[1]?.id}/reject`, { note: '' }),
  );

  // Requests and quotations
  await step(null, () =>
    post('/inquiries', {
      need: 'part',
      message: 'x',
      email: 'a@example.com',
      language: 'en',
      template: 'a',
      company: '',
      contactName: '',
      phone: '',
    }),
  );
  const [inquiry] = await connection.db.select().from(inquiries);
  await step('inquiry.status', () =>
    patch(`/inquiries/${inquiry?.id}/status`, { current: 'new', status: 'in_progress' }),
  );
  await step('email.queued', () =>
    post(`/inquiries/${inquiry?.id}/reply`, { key: 'press-0001', message: 'Hello' }),
  );
  await server.mailer.settled();
  const offer = await step('quotation.created', () => post('/quotations'));
  const offerAt = `/quotations/${offer.id}`;
  const filled = await step('quotation.updated', () =>
    put(offerAt, {
      ...offer.values,
      customerCompany: 'Sample',
      items: [{ description: 'x', partNumber: '', quantity: '1', unitPrice: '1' }],
      seenAt: offer.updatedAt,
    }),
  );
  await step('quotation.issued', () => post(`${offerAt}/issue`, { seenAt: filled.updatedAt }));
  await step('document.opened', () => post(`${offerAt}/pdf`));
  failNext = true;
  await step('email.queued', () =>
    post(`${offerAt}/email`, { key: 'press-0001', to: 'a@example.com', message: '' }),
  );
  await server.mailer.settled();
  const { emails } = await get(`/emails?type=quotations&id=${offer.id}`);
  await step('email.queued', () => post(`/emails/${emails[0].id}/retry`));
  await server.mailer.settled();
  await step('quotation.status', () =>
    patch(`${offerAt}/status`, { current: 'sent', status: 'accepted', note: '' }),
  );
  const copy = await step('quotation.created', () => post(`${offerAt}/duplicate`));
  await step('quotation.deleted', () => remove(`/quotations/${copy.id}`));

  // Leaving
  await step('auth.password_changed', () =>
    post('/auth/password', { currentPassword: PASSWORD, newPassword: 'copper lantern harbor' }),
  );
  await step('auth.logout', () => post('/auth/logout'));
  const known = (await readLog()).length;
  const answers: number[] = [];
  for (let count = 0; count < 7; count += 1) {
    const { status } = await post('/auth/login', {
      email: 'new@example.com',
      password: 'wrong one',
    });
    answers.push(status);
  }
  expect(answers).toEqual([401, 401, 401, 401, 401, 429, 429]);
  const attempts = (await readLog()).slice(known).map(({ action }) => action);
  // Sorted, because entries of the same millisecond have no order
  expect(attempts.toSorted()).toEqual([
    ...Array(5).fill('auth.login_failed'),
    'auth.login_limited',
  ]);
  for (const action of attempts) seen.add(action);

  // A new action needs a step here
  expect([...seen].toSorted()).toEqual([...AUDIT_ACTIONS].toSorted());
});
