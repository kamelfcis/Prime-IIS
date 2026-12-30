import { mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  adminUsers,
  auditLogs,
  companySettings,
  connect,
  mediaAssets,
  mediaUsages,
  productCategories,
  runMigrations,
  seedBase,
  services,
  type Connection,
} from '@prime/database';
import {
  apiErrorSchema,
  CLIENT_HEADER,
  documentLinkSchema,
  FILE_NAME_HEADER,
  mediaDetailSchema,
  mediaPageSchema,
  uploadResultSchema,
  type RoleKey,
} from '@prime/shared';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { cleanStorage } from '../src/clean-storage';
import { APPROVED_ASSETS, importAssets, type ApprovedAsset } from '../src/import-assets';
import { createLogger } from '../src/logger';
import { createModules } from '../src/modules';
import { hashPassword } from '../src/modules/auth/passwords';
import { checksum } from '../src/modules/media/pictures';
import { createStore, type ObjectStore } from '../src/storage';

const PASSWORD = 'violet kettle orbit';
const root = mkdtempSync(path.join(tmpdir(), 'prime-media-'));
const files = path.join(root, 'storage');
let connection: Connection;
let store: ObjectStore;
let passwordHash = '';
/** The one that signedIn made last. */
let app: Express;

beforeAll(async () => {
  connection = await connect({ url: pathToFileURL(path.join(root, 'media.db')).href });
  await runMigrations(connection);
  await seedBase(connection);
  passwordHash = await hashPassword(PASSWORD);
  await connection.db.insert(adminUsers).values(
    (['owner', 'editor', 'sales'] as const).map((role) => ({
      id: `user-${role}`,
      email: `${role}@example.com`,
      name: role,
      roleId: `role-${role}`,
      passwordHash,
    })),
  );
});
afterAll(() => {
  connection.close();
  try {
    rmSync(root, { recursive: true, force: true });
  } catch {
    // Windows can still hold the file for a moment. It is in the temporary folder
  }
});
beforeEach(async () => {
  rmSync(files, { recursive: true, force: true });
  store = createStore({ kind: 'local', folder: files, baseUrl: '' });
  const { db } = connection;
  await db.update(services).set({ mediaId: null, deletedAt: null });
  await db.update(productCategories).set({ mediaId: null });
  await db.update(companySettings).set({ logoMediaId: null, logoReversedMediaId: null });
  await db.delete(mediaUsages);
  await db.delete(mediaAssets);
});

async function signedIn(role: RoleKey = 'editor') {
  app = createApp({
    config: { webOrigins: [] },
    logger: createLogger('silent'),
    ...createModules({
      db: connection.db,
      store,
      logger: createLogger('silent'),
      hashSecret: 'x'.repeat(32),
      secureCookie: false,
    }),
    ...(store.router ? { files: store.router } : {}),
  });
  const agent = request.agent(app).set(CLIENT_HEADER, 'test');
  await agent
    .post('/v1/auth/login')
    .send({ email: `${role}@example.com`, password: PASSWORD })
    .expect(204);
  return agent;
}
type Agent = Awaited<ReturnType<typeof signedIn>>;

const picture = (background: string, width = 1200, height = 800) =>
  sharp({ create: { width, height, channels: 3, background } })
    .jpeg()
    .toBuffer();
const upload = (agent: Agent, bytes: Buffer, name = 'motor.jpg', folder = 'services') =>
  agent
    .post(`/v1/media?folder=${folder}`)
    .set('Content-Type', 'image/jpeg')
    .set(FILE_NAME_HEADER, encodeURIComponent(name))
    .send(bytes);
const uploaded = async (agent: Agent, bytes: Buffer, name?: string, folder?: string) =>
  uploadResultSchema.parse((await upload(agent, bytes, name, folder)).body).item;
const errorOf = (res: { body: unknown }) => apiErrorSchema.parse(res.body).error;
const stored = (visibility: 'public' | 'private') => store.list(visibility);

describe('uploading', () => {
  it('stores the picture, its sizes and its row, and serves it to everyone', async () => {
    const agent = await signedIn();
    const res = await upload(agent, await picture('#f97316'), 'صورة المحرك.jpg').expect(201);
    const { item } = uploadResultSchema.parse(res.body);
    expect(item).toMatchObject({
      filename: 'صورة المحرك.jpg',
      folder: 'services',
      mimeType: 'image/webp',
      width: 1200,
      height: 800,
    });
    expect(item.sources.map(({ width }) => width)).toEqual([480, 960, 1200]);
    for (const url of [item.thumbnailUrl, ...item.sources.map((source) => source.url)]) {
      // Without the session
      const file = await request(app).get(url).expect(200);
      expect(file.headers['content-type']).toBe('image/webp');
      expect(file.headers['cache-control']).toContain('immutable');
      expect(file.headers['x-content-type-options']).toBe('nosniff');
    }
    const [row] = await connection.db.select().from(mediaAssets);
    expect(row).toMatchObject({ uploadedBy: 'user-editor', processingStatus: 'ready' });
    expect(JSON.stringify(row).length).toBeLessThan(1000);
  });

  it('keeps one copy of the same picture', async () => {
    const agent = await signedIn();
    const bytes = await picture('#0b1826');
    const first = await uploaded(agent, bytes);
    const again = uploadResultSchema.parse(
      (await upload(agent, bytes, 'copy.jpg').expect(200)).body,
    );
    expect(again).toMatchObject({ reused: true, item: { id: first.id, filename: 'motor.jpg' } });
    const other = await picture('#123456');
    const both = await Promise.all([upload(agent, other), upload(agent, other)]);
    expect(both.map(({ status }) => status).every((status) => status < 300)).toBe(true);
    expect(await connection.db.select().from(mediaAssets)).toHaveLength(2);
    expect(await stored('public')).toHaveLength(8);
  });

  it('refuses a wrong file and stores nothing', async () => {
    const agent = await signedIn();
    const script = Buffer.from('<svg onload="alert(1)"/>');
    expect(errorOf(await upload(agent, script, 'logo.jpg').expect(422)).fields).toEqual({
      file: 'type',
    });
    await upload(agent, Buffer.alloc(15 * 1024 * 1024 + 1)).expect(413);
    await upload(agent, await picture('red'), 'x.jpg', 'quotations').expect(422);
    await upload(agent, await picture('red'), 'x.jpg', '../outside').expect(422);
    await agent.post('/v1/media?folder=services').send({ file: 'x' }).expect(400);
    expect(await stored('public')).toHaveLength(0);
    expect(await connection.db.select().from(mediaAssets)).toHaveLength(0);
  });

  it('does not read a file from someone who may not upload', async () => {
    const file = Buffer.from('any content');
    expect((await upload(await signedIn('sales'), file)).status).toBe(403);
    const visitor = request.agent(app).set(CLIENT_HEADER, 'test') as unknown as Agent;
    expect((await upload(visitor, file)).status).toBe(401);
  });

  it('leaves no files behind when the row cannot be stored, and no row without files', async () => {
    const agent = await signedIn();
    await connection.client.execute(
      "create trigger test_refuse before insert on media_assets begin select raise(abort, 'full'); end",
    );
    try {
      await upload(agent, await picture('red')).expect(500);
    } finally {
      await connection.client.execute('drop trigger test_refuse');
    }
    expect(await stored('public')).toHaveLength(0);
    const put = vi.spyOn(store, 'put').mockRejectedValue(new Error('storage is down'));
    await upload(agent, await picture('red')).expect(500);
    put.mockRestore();
    expect(await connection.db.select().from(mediaAssets)).toHaveLength(0);
  });
});

describe('the library', () => {
  it('searches names and descriptions, filters and pages', async () => {
    const agent = await signedIn();
    const motor = await uploaded(agent, await picture('red'), 'motor_1.jpg');
    await uploaded(agent, await picture('green'), 'motorX1.jpg', 'products');
    await uploaded(agent, await picture('blue'), 'plc.jpg');
    await agent.patch(`/v1/media/${motor.id}`).send({ altAr: ' محرك أحمر ' }).expect(200);
    const list = async (query: string) =>
      mediaPageSchema.parse((await agent.get(`/v1/media?${query}`).expect(200)).body);
    const names = async (query: string) => (await list(query)).items.map((item) => item.filename);
    expect(await names('')).toEqual(['plc.jpg', 'motorX1.jpg', 'motor_1.jpg']);
    expect(await names('q=motor')).toHaveLength(2);
    // "_" is not a wildcard
    expect(await names('q=motor_1')).toEqual(['motor_1.jpg']);
    expect(await names(`q=${encodeURIComponent('أحمر')}`)).toEqual(['motor_1.jpg']);
    expect(await names('folder=products')).toEqual(['motorX1.jpg']);
    expect(await list('pageSize=2&page=2')).toMatchObject({ total: 3, items: [{}] });
  });

  it('refuses to delete a used picture, and says where it is used', async () => {
    const agent = await signedIn();
    const { db } = connection;
    const item = await uploaded(agent, await picture('red'));
    const service = eq(services.id, 'service-spare-parts');
    await db.update(services).set({ mediaId: item.id }).where(service);
    await db.insert(mediaUsages).values({
      mediaId: item.id,
      entityType: 'content_sections',
      entityId: 'home',
      field: 'image',
    });
    const refused = errorOf(await agent.delete(`/v1/media/${item.id}`).expect(409));
    expect(refused.uses).toHaveLength(2);
    expect(refused.uses).toContainEqual({
      table: 'services',
      id: 'service-spare-parts',
      nameAr: 'توريد قطع الغيار والمعدات',
      nameEn: 'Spare parts and equipment supply',
    });
    const { body } = await agent.get(`/v1/media/${item.id}`).expect(200);
    expect(mediaDetailSchema.parse(body).uses).toHaveLength(2);
    expect(await stored('public')).toHaveLength(4);

    await db.delete(mediaUsages);
    await db.update(services).set({ mediaId: null }).where(service);
    await agent.delete(`/v1/media/${item.id}`).expect(204);
    await agent.get(`/v1/media/${item.id}`).expect(404);
    await request(app).get(item.url).expect(404);
    expect(await stored('public')).toHaveLength(0);
    // The same picture can come back
    await upload(agent, await picture('red')).expect(201);
  });

  it('replaces a picture everywhere, and keeps the old address alive for a while', async () => {
    const agent = await signedIn();
    const item = await uploaded(agent, await picture('red'));
    const other = await uploaded(agent, await picture('blue'));
    const replace = (bytes: Buffer) =>
      agent
        .put(`/v1/media/${item.id}/file`)
        .set(FILE_NAME_HEADER, 'new.jpg')
        .set('Content-Type', 'image/jpeg')
        .send(bytes);
    const changed = mediaDetailSchema.parse(
      (await replace(await picture('green', 500, 500)).expect(200)).body,
    );
    expect(changed).toMatchObject({ id: item.id, width: 500, filename: 'new.jpg' });
    expect(changed.url).not.toBe(item.url);
    await request(app).get(changed.url).expect(200);
    await request(app).get(item.url).expect(200);
    expect(errorOf(await replace(await picture('blue')).expect(409)).fields).toEqual({
      file: 'duplicate',
    });
    await replace(Buffer.from('broken')).expect(422);
    const now = await agent.get(`/v1/media/${item.id}`);
    expect(now.body.url).toBe(changed.url);

    // Cleaning removes the old version only, and only when it is old enough
    const place = { db: connection.db, store };
    expect(await cleanStorage(place, { apply: true, days: 30 })).toEqual([]);
    for (const { key } of await stored('public')) {
      utimesSync(path.join(files, 'public', key), new Date(0), new Date(0));
    }
    expect(await cleanStorage(place, { days: 30 })).toHaveLength(4);
    await cleanStorage(place, { apply: true, days: 30 });
    await request(app).get(item.url).expect(404);
    for (const { url } of [changed, other]) await request(app).get(url).expect(200);
  });

  it('answers clearly when two pictures get the same new content at once', async () => {
    const agent = await signedIn();
    const items = [
      await uploaded(agent, await picture('red')),
      await uploaded(agent, await picture('blue')),
    ];
    const same = await picture('white');
    const answers = await Promise.all(
      items.map(({ id }) =>
        agent.put(`/v1/media/${id}/file`).set('Content-Type', 'image/jpeg').send(same),
      ),
    );
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
    // The winner and the untouched one still open
    for (const { id } of items) {
      const { body } = await agent.get(`/v1/media/${id}`);
      await request(app).get(body.url).expect(200);
    }
  });

  it('never cleans with an empty library', async () => {
    await expect(cleanStorage({ db: connection.db, store }, { apply: true })).rejects.toThrow(
      'library is empty',
    );
  });

  it('writes every change into the audit log', async () => {
    const agent = await signedIn();
    const item = await uploaded(agent, await picture('red'), 'audited.jpg');
    await agent.patch(`/v1/media/${item.id}`).send({ altEn: 'Red' });
    await agent.delete(`/v1/media/${item.id}`);
    const rows = await connection.db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.entityId, item.id))
      .orderBy(auditLogs.id);
    expect(rows.map(({ action }) => action)).toEqual([
      'media.uploaded',
      'media.updated',
      'media.deleted',
    ]);
  });
});

describe('private documents', () => {
  const PDF = Buffer.from('%PDF-1.7 company profile');
  const DOCUMENT: ApprovedAsset = {
    id: 'profile',
    path: 'profile.pdf',
    folder: 'company-profiles',
    as: 'original',
    altEn: '',
    altAr: '',
    sha256: checksum(PDF),
  };
  beforeEach(async () => {
    writeFileSync(path.join(root, 'profile.pdf'), PDF);
    await importAssets(
      { db: connection.db, store },
      { source: root, apply: true, assets: [DOCUMENT] },
    );
  });
  const link = (agent: Agent) => agent.post('/v1/documents/profile/link');

  it('open only through a link that ends after five minutes', async () => {
    const owner = await signedIn('owner');
    const { url } = documentLinkSchema.parse((await link(owner).expect(200)).body);
    const anyone = request(app);
    const file = await anyone.get(url).expect(200);
    expect(file.headers['content-disposition']).toContain('attachment; filename="profile.pdf"');
    expect(file.headers['cache-control']).toBe('no-store');

    const [row] = await connection.db.select().from(mediaAssets);
    const key = row?.objectKey ?? '';
    expect(row?.visibility).toBe('private');
    await anyone.get(`/files/public/${key}`).expect(404);
    await anyone.get(`/files/public/../private/${key}`).expect(404);
    await anyone.get(`/files/public/..%2fprivate%2f${key}`).expect((res) => {
      expect([403, 404]).toContain(res.status);
    });
    await anyone.get(`/files/private/${key}`).expect(403);
    await anyone.get(url.replace(/expires=\d/, 'expires=9')).expect(403);
    vi.setSystemTime(Date.now() + 5 * 60_000 + 1000);
    try {
      await anyone.get(url).expect(403);
    } finally {
      vi.useRealTimers();
    }
  });

  it('need the right for this kind of document, and stay out of the picture library', async () => {
    const editor = await signedIn('editor');
    await link(editor).expect(403);
    await link(await signedIn('sales')).expect(403);
    await editor.get('/v1/media/profile').expect(404);
    await editor.delete('/v1/media/profile').expect(404);
    expect((await editor.get('/v1/media')).body.total).toBe(0);
  });
});

describe('importing approved files', () => {
  const asset = (name: string, bytes: Buffer, more: Partial<ApprovedAsset> = {}): ApprovedAsset => {
    writeFileSync(path.join(root, name), bytes);
    return {
      id: name.replace('.', '-'),
      path: name,
      folder: 'branding',
      as: 'original',
      altEn: 'Logo',
      altAr: 'لوجو',
      sha256: checksum(bytes),
      ...more,
    };
  };
  const results = async (assets: ApprovedAsset[], apply = true) =>
    (await importAssets({ db: connection.db, store }, { source: root, apply, assets })).map(
      ({ result }) => result,
    );

  it('notes the use by a template only while the template names the picture', async () => {
    const usedBy = ['website_template_configs.presentation:a'];
    const more = { folder: 'website', as: 'picture', usedBy } as const;
    await results([
      asset('hero.jpg', await picture('red'), { ...more, usedBy, id: 'picture-motor-light' }),
      asset('old.jpg', await picture('blue'), { ...more, usedBy, id: 'picture-nobody-shows' }),
    ]);
    const uses = await connection.db.select().from(mediaUsages);
    expect(uses.map(({ mediaId }) => mediaId)).toEqual(['picture-motor-light']);
  });

  it('uploads once, fills empty places, and leaves the originals alone', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>');
    const assets = [
      asset('logo.svg', svg, { usedBy: ['company_settings.logo_media_id:1'] }),
      asset('drives.jpg', await picture('red'), {
        folder: 'website',
        as: 'picture',
        usedBy: ['product_categories.media_id:category-plcs'],
      }),
    ];
    const originals = () => assets.map((item) => readFileSync(path.join(root, item.path)));
    const before = originals();
    expect(await results(assets, false)).toEqual(['new', 'new']);
    expect(await stored('public')).toHaveLength(0);
    expect(await results(assets)).toEqual(['uploaded', 'uploaded']);
    const files = await stored('public');
    expect(await results(assets)).toEqual(['same', 'same']);
    expect(await stored('public')).toEqual(files);
    const [company] = await connection.db.select().from(companySettings);
    expect(company?.logoMediaId).toBe('logo-svg');
    const plcs = await connection.db.query.productCategories.findFirst({
      where: eq(productCategories.id, 'category-plcs'),
    });
    expect(plcs?.mediaId).toBe('drives-jpg');
    // A file that got lost comes back
    await store.remove('public', [files[0]?.key ?? '']);
    expect((await results(assets)).sort()).toEqual(['files restored', 'same']);
    expect(await stored('public')).toHaveLength(files.length);
    expect(originals()).toEqual(before);
  });

  it('does not undo what people did in the dashboard', async () => {
    const assets = [
      asset('one.jpg', await picture('red'), { as: 'picture' }),
      asset('two.jpg', await picture('blue'), { as: 'picture' }),
    ];
    await results(assets);
    const agent = await signedIn();
    await agent
      .put('/v1/media/one-jpg/file')
      .set('Content-Type', 'image/png')
      .send(await picture('green'))
      .expect(200);
    await agent.delete('/v1/media/two-jpg').expect(204);
    expect(await results(assets)).toEqual([
      'changed in the dashboard, left alone',
      'deleted in the dashboard, left alone',
    ]);
  });

  it('recognises a file that someone uploaded by hand before', async () => {
    const bytes = await picture('red');
    const assets = [asset('hand.jpg', bytes, { as: 'picture' })];
    const agent = await signedIn();
    const item = await uploaded(agent, bytes);
    expect(await results(assets)).toEqual(['same']);
    await store.remove('public', [(await stored('public'))[0]?.key ?? '']);
    expect(await results(assets)).toEqual(['files restored']);
    expect(await stored('public')).toHaveLength(4);
    await agent.delete(`/v1/media/${item.id}`).expect(204);
    expect(await results(assets)).toEqual(['deleted in the dashboard, left alone']);
  });

  it('survives two imports at the same moment', async () => {
    const assets = [asset('both.jpg', await picture('blue'), { as: 'picture' })];
    await Promise.all([results(assets), results(assets)]);
    expect(await results(assets)).toEqual(['same']);
    expect(await stored('public')).toHaveLength(4);
  });

  it('refuses a file that is not the approved one', async () => {
    const changed = { ...asset('logo.svg', Buffer.from('<svg/>')), sha256: 'other' };
    expect(await results([changed, { ...changed, path: 'nothing.svg' }])).toEqual([
      'not the approved file',
      'missing',
    ]);
    expect(await stored('public')).toHaveLength(0);
  });

  it('has a clean list: one id and one entry per file, and only PDFs are private', () => {
    for (const key of ['id', 'path', 'sha256'] as const) {
      expect(new Set(APPROVED_ASSETS.map((item) => item[key])).size).toBe(APPROVED_ASSETS.length);
    }
    for (const item of APPROVED_ASSETS) {
      expect(item.folder === 'company-profiles').toBe(item.path.endsWith('.pdf'));
      expect(item.path).not.toMatch(/Concepts|Exploration/);
      expect(item.altAr && item.altEn).toBeTruthy();
    }
  });
});
