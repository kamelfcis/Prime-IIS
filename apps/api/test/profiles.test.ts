import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  adminUsers,
  companySettings,
  connect,
  documentLinks,
  mediaAssets,
  profileRequests,
  runMigrations,
  seedBase,
  type Connection,
} from '@prime/database';
import {
  CLIENT_HEADER,
  issuedLinkSchema,
  LANGUAGES,
  profileRequestPageSchema,
  profileSchema,
  profileVersionsSchema,
  type Profile,
  type ProfileContent,
  type RoleKey,
} from '@prime/shared';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { createLogger } from '../src/logger';
import { createModules } from '../src/modules';
import { hashPassword } from '../src/modules/auth/passwords';
import { PROFILE_PAGES } from '../src/modules/profiles/document';
import { createStore, type ObjectStore } from '../src/storage';

const PASSWORD = 'violet kettle orbit';
let folder = '';
let connection: Connection;
let store: ObjectStore;
let app: ReturnType<typeof createApp>;
let printed: string[];

beforeEach(async () => {
  printed = [];
  folder = mkdtempSync(path.join(tmpdir(), 'prime-profile-'));
  connection = await connect({ url: pathToFileURL(path.join(folder, 'p.db')).href });
  await runMigrations(connection);
  await seedBase(connection);
  store = createStore({
    kind: 'local',
    folder: path.join(folder, 'files'),
    baseUrl: 'http://files.test',
  });
  const logger = createLogger('silent');
  app = createApp({
    config: { webOrigins: [] },
    logger,
    ...createModules({
      db: connection.db,
      store,
      printer: {
        print: async (html) => {
          printed.push(html);
          return Buffer.from(`%PDF-1.7 ${printed.length}`);
        },
        close: async () => {},
      },
      logger,
      hashSecret: 'x'.repeat(32),
      secureCookie: false,
    }),
  });
  // Every picture that the approved pages use
  const ids = new Set(
    LANGUAGES.flatMap((language) =>
      PROFILE_PAGES[language].flatMap(({ pictures }) => Object.values(pictures)),
    ),
  );
  ids.delete('cover-motor');
  for (const id of [...ids, 'other']) await addPicture(id);
});
afterEach(() => {
  connection.close();
  try {
    rmSync(folder, { recursive: true, force: true });
  } catch {
    // Windows can still hold the file for a moment. It is in the temporary folder
  }
});
async function addPicture(id: string) {
  const objectKey = `website/${id}/x/1.webp`;
  await store.put('public', {
    key: objectKey,
    body: Buffer.from(`picture ${id}`),
    contentType: 'image/webp',
  });
  await connection.db.insert(mediaAssets).values({
    id,
    visibility: 'public',
    objectKey,
    originalFilename: `${id}.webp`,
    mimeType: 'image/webp',
    sizeBytes: 10,
    sha256: id.padEnd(64, '0'),
  });
}
async function signIn(role: RoleKey = 'owner') {
  const email = `${role}@example.com`;
  await connection.db.insert(adminUsers).values({
    id: `user-${role}`,
    email,
    name: `Test ${role}`,
    roleId: `role-${role}`,
    passwordHash: await hashPassword(PASSWORD),
  });
  const agent = request.agent(app).set(CLIENT_HEADER, 'web');
  await agent.post('/v1/auth/login').send({ email, password: PASSWORD }).expect(204);
  return agent;
}
type Agent = Awaited<ReturnType<typeof signIn>>;
const parse = (response: { body: unknown }): Profile => profileSchema.parse(response.body);
const start = async (agent: Agent, language = 'en') =>
  parse(await agent.post('/v1/profiles').send({ language }).expect(201));
const save = (agent: Agent, { id, content, updatedAt }: Profile, change: Partial<ProfileContent>) =>
  agent.put(`/v1/profiles/${id}`).send({ content: { ...content, ...change }, seenAt: updatedAt });
const approve = (agent: Agent, { id, updatedAt }: Profile) =>
  agent.post(`/v1/profiles/${id}/approve`).send({ seenAt: updatedAt });
const draw = async (agent: Agent, { id, content }: Profile, page?: string): Promise<string> =>
  (await agent.post(`/v1/profiles/${id}/preview`).send({ content, page }).expect(200)).body.html;

describe('versions of the company profile', () => {
  it('start with the 16 approved pages, without any placeholder', async () => {
    const agent = await signIn();
    for (const language of LANGUAGES) {
      const draft = await start(agent, language);
      expect(draft).toMatchObject({ version: 1, status: 'draft', isActive: false });
      expect(draft.pages).toHaveLength(16);
      const html = await draw(agent, draft);
      expect(html.match(/<section class="page">/g)).toHaveLength(16);
      const text = html.replace(/<style>[\s\S]*?<\/style>|<[^>]*>/g, ' ');
      expect(text).not.toMatch(/\[[^\]]+\]|\{\{|undefined|null/);
      // Known facts are there, unknown ones leave no empty line
      expect(text).toContain('+20 100 357 5885');
      expect(html).not.toMatch(/>(Address|العنوان)</);
    }
  });

  it('change texts, pictures and order, and count the pages again', async () => {
    const agent = await signIn();
    const draft = await start(agent);
    const order = [...draft.content.order];
    // Page 7 moves before page 6, and page 5 disappears
    [order[5], order[6]] = [order[6] ?? '', order[5] ?? ''];
    const saved = parse(
      await save(agent, draft, {
        order,
        hidden: ['05'],
        texts: { '07.0': 'Motors & <drives>' },
        pictures: { '07.0': 'other' },
      }).expect(200),
    );
    const motors = await draw(agent, saved, '07');
    expect(motors).toContain('Motors &amp; &lt;drives&gt;');
    expect(motors).toContain('website/other/');
    expect(motors).toMatch(/>5<\/span>\s*<\/div>\s*<\/div>\s*<\/section>/);
    const contents = (await draw(agent, saved, '02')).replace(/<style>[\s\S]*?<\/style>/, '');
    expect(contents).not.toContain('Core services');
    const [motorsAt, partsAt] = ['Electrical motors', 'Industrial spare parts'].map((title) =>
      contents.indexOf(title),
    );
    expect(motorsAt).toBeGreaterThanOrEqual(0);
    expect(motorsAt).toBeLessThan(partsAt ?? 0);
    // A picture in use stays in the library
    await agent.delete('/v1/media/other').expect(409);

    await save(agent, draft, {}).expect(409);
    const bad = [{ texts: { '07.99': 'x' } }, { hidden: ['77'] }, { pictures: { '07.0': 'gone' } }];
    for (const change of bad) await save(agent, saved, change).expect(422);
  });

  it('are printed with their pictures, stored privately and then frozen', async () => {
    const agent = await signIn();
    const draft = await start(agent);
    const approved = parse(await approve(agent, draft).expect(200));
    expect(approved).toMatchObject({ status: 'approved', isActive: true });
    expect(printed[0]).toContain(`base64,${Buffer.from('picture picture-plc').toString('base64')}`);
    expect(printed[0]).not.toMatch(/src="http/);
    await save(agent, approved, {}).expect(409);
    await agent.delete(`/v1/profiles/${draft.id}`).expect(409);
    const file = await agent.post(`/v1/profiles/${draft.id}/pdf`).expect(200);
    expect(file.body.toString()).toBe('%PDF-1.7 1');

    // The next version continues from here, and one can go back
    const second = await start(agent);
    expect(second.version).toBe(2);
    await approve(agent, second).expect(200);
    const active = async () =>
      profileVersionsSchema
        .parse((await agent.get('/v1/profiles')).body)
        .versions.filter(({ isActive }) => isActive)
        .map(({ version }) => version);
    expect(await active()).toEqual([2]);
    await agent.post(`/v1/profiles/${draft.id}/activate`).expect(200);
    expect(await active()).toEqual([1]);
  });

  it('leave a text out that was emptied, and keep the pictures of the approved pages', async () => {
    const agent = await signIn();
    const draft = await start(agent);
    const before = await draw(agent, draft, '07');
    const [text] = draft.pages.find(({ id }) => id === '07')?.texts ?? [];
    expect(before).toContain(text?.approved);
    const saved = parse(await save(agent, draft, { texts: { [text?.key ?? '']: '' } }).expect(200));
    expect(await draw(agent, saved, '07')).not.toContain(text?.approved);
    const picture = draft.pages.find(({ id }) => id === '07')?.pictures[0]?.approvedId;
    await agent.delete(`/v1/media/${picture}`).expect(409);
    await agent.delete(`/v1/profiles/${draft.id}`).expect(204);
    await agent.delete(`/v1/media/${picture}`).expect(204);
  });

  it('refuse a placeholder of any length', async () => {
    const agent = await signIn();
    for (const address of ['[X]', `[${'long '.repeat(20)}]`]) {
      await connection.db.update(companySettings).set({ addressEn: address });
      await approve(agent, await start(agent)).expect(422);
    }
  });

  it('refuse a forgotten placeholder', async () => {
    const agent = await signIn();
    await connection.db.update(companySettings).set({ addressEn: '[Street, city]' });
    const refused = await approve(agent, await start(agent)).expect(422);
    expect(refused.body.error.fields).toEqual({ content: 'placeholder' });
    expect(printed).toEqual([]);
  });
});

const tokenOf = (url: string | null) => url && new URL(url).pathname.split('/').at(-1);

describe('requests for the profile', () => {
  const ask = (body: object = {}) =>
    request(app)
      .post('/v1/profile-requests')
      .set(CLIENT_HEADER, 'web')
      .send({ email: 'buyer@example.com', language: 'en', ...body });
  const openLink = (url: string | null) =>
    request(app)
      .post(`/v1/documents/open/${tokenOf(url)}`)
      .set(CLIENT_HEADER, 'web');
  const list = async (agent: Agent) =>
    profileRequestPageSchema.parse((await agent.get('/v1/profile-requests').expect(200)).body)
      .requests;

  it('give no access before a person approves', async () => {
    await ask({ email: 'x' }).expect(422);
    await ask().expect(201);
    // Asking twice does not fill the list, and the answer does not tell
    expect((await ask().expect(201)).body).toEqual({ reference: 'OK' });
    const agent = await signIn();
    const [pending] = await list(agent);
    expect(await list(agent)).toHaveLength(1);
    expect(pending).toMatchObject({ status: 'pending', link: null });
    const at = `/v1/profile-requests/${pending?.id}`;
    await agent.post(`${at}/link`).expect(409);
    const early = await agent.post(`${at}/approve`).expect(409);
    expect(early.body.error.fields).toEqual({ id: 'no_profile' });

    await approve(agent, await start(agent)).expect(200);
    const { url, request: decided } = issuedLinkSchema.parse(
      (await agent.post(`${at}/approve`).expect(200)).body,
    );
    expect(decided).toMatchObject({ status: 'approved', decidedBy: 'Test owner' });
    expect(url).toMatch(/^https:\/\/www\.primeiis\.com\/document\/[\w-]{32}\?lang=en$/);
    const opened = await openLink(url).expect(200);
    expect(opened.body.url).toContain('company-profiles/');
    // The key itself is nowhere in the database
    const [stored] = await connection.db.select().from(documentLinks);
    expect(JSON.stringify(stored)).not.toContain(tokenOf(url));
    await agent.post(`${at}/approve`).expect(409);
  });

  it('end links by time, by number and by a newer one', async () => {
    const agent = await signIn();
    await approve(agent, await start(agent)).expect(200);
    await ask().expect(201);
    const [pending] = await list(agent);
    const at = `/v1/profile-requests/${pending?.id}`;
    const first = issuedLinkSchema.parse((await agent.post(`${at}/approve`)).body).url;
    const second = issuedLinkSchema.parse((await agent.post(`${at}/link`).expect(200)).body).url;
    await openLink(first).expect(404);
    for (let count = 0; count < 10; count += 1) await openLink(second).expect(200);
    await openLink(second).expect(404);
    expect((await list(agent))[0]?.link).toMatchObject({ downloads: 10, isOpen: false });

    const third = issuedLinkSchema.parse((await agent.post(`${at}/link`)).body).url;
    await connection.db.update(documentLinks).set({ expiresAt: new Date(Date.now() - 1000) });
    await openLink(third).expect(404);
    await openLink('https://x/made-up').expect(404);
  });

  it('lead to the page, also when the website in the settings is a page itself', async () => {
    await connection.db.update(companySettings).set({ website: 'https://www.example.com/en' });
    const agent = await signIn();
    await approve(agent, await start(agent)).expect(200);
    await ask().expect(201);
    const at = `/v1/profile-requests/${(await list(agent))[0]?.id}`;
    const { url } = issuedLinkSchema.parse((await agent.post(`${at}/approve`)).body);
    expect(url).toMatch(/^https:\/\/www\.example\.com\/document\//);
  });

  it('can be rejected with a note, once', async () => {
    await ask().expect(201);
    const agent = await signIn();
    const at = `/v1/profile-requests/${(await list(agent))[0]?.id}`;
    await agent.post(`${at}/reject`).send({ note: 'Competitor' }).expect(200);
    expect((await list(agent))[0]).toMatchObject({ status: 'rejected', note: 'Competitor' });
    await agent.post(`${at}/reject`).send({}).expect(409);
    expect(await connection.db.select().from(profileRequests)).toHaveLength(1);
    // After a decision, the same person may ask again
    await ask().expect(201);
    expect(await list(agent)).toHaveLength(2);
  });

  it('and versions are closed for other roles', async () => {
    const sales = await signIn('sales');
    for (const at of ['/v1/profiles', '/v1/profile-requests']) {
      await request(app).get(at).expect(401);
      await sales.get(at).expect(403);
    }
  });
});
