import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  adminUsers,
  auditLogs,
  companySettings,
  connect,
  contentSections,
  equipmentBrands,
  mediaAssets,
  mediaUsages,
  productCategories,
  publishedSnapshots,
  runMigrations,
  seedBase,
  services,
  socialLinks,
  templateActivations,
  websiteTemplateConfigs,
  type Connection,
} from '@prime/database';
import {
  CLIENT_HEADER,
  LANGUAGES,
  previewLinkSchema,
  siteSnapshotSchema,
  TEMPLATE_IDS,
  type RoleKey,
  type SiteSnapshot,
  type TemplateId,
  websiteStatusSchema,
} from '@prime/shared';
import { eq, sql } from 'drizzle-orm';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { APPROVED_ASSETS } from '../src/import-assets';
import { createLogger } from '../src/logger';
import { createModules } from '../src/modules';
import { hashPassword } from '../src/modules/auth/passwords';
import { findUses } from '../src/modules/media/uses';
import type { SiteRenderer } from '../src/modules/site/renderer';
import { createStore, type ObjectStore } from '../src/storage';

const PASSWORD = 'violet kettle orbit';
let folder = '';
let connection: Connection;
let logLines: string[] = [];

beforeEach(async () => {
  logLines = [];
  folder = mkdtempSync(path.join(tmpdir(), 'prime-site-'));
  connection = await connect({ url: pathToFileURL(path.join(folder, 'site.db')).href });
  await runMigrations(connection);
  await seedBase(connection);
});
afterEach(() => {
  connection.close();
  try {
    rmSync(folder, { recursive: true, force: true });
  } catch {
    // Windows can still hold the file for a moment. It is in the temporary folder
  }
});

/** Draws pages like the real one, only simpler. */
const createRenderer = (build = 'build1'): SiteRenderer => ({
  build,
  renderSite: async (content, template) =>
    LANGUAGES.map((language) => ({
      key: `${language}/index.html`,
      html: `${build} ${template} ${content[language][template].presentation.heroTitle}`,
    })),
});
const createTestStore = () =>
  createStore({ kind: 'local', folder: path.join(folder, 'files'), baseUrl: 'http://files.test' });

function createTestApp({
  store = createTestStore(),
  renderer = null,
}: { store?: ObjectStore; renderer?: SiteRenderer | null } = {}) {
  const logger = createLogger('info', { write: (line) => void logLines.push(line) });
  const { website, ...modules } = createModules({
    db: connection.db,
    store,
    renderer,
    logger,
    hashSecret: 'x'.repeat(32),
    secureCookie: false,
  });
  const app = createApp({ config: { webOrigins: [] }, logger, ...modules });
  return Object.assign(app, { website, store });
}
const read = async (query = 'language=en'): Promise<SiteSnapshot> => {
  const response = await request(createTestApp()).get(`/v1/site?${query}`).expect(200);
  return siteSnapshotSchema.parse(response.body);
};

/** The rows of the approved pictures, without files. The addresses come from the rows. */
const addPictures = () =>
  connection.db.insert(mediaAssets).values(
    APPROVED_ASSETS.filter(({ usedBy }) => usedBy?.some((use) => use.includes('presentation'))).map(
      ({ id, altAr, altEn, sha256 }) => ({
        id,
        visibility: 'public' as const,
        objectKey: `website/${id}/x/1600.webp`,
        originalFilename: `${id}.webp`,
        mimeType: 'image/webp',
        sizeBytes: 1,
        width: 1600,
        height: 1000,
        folder: 'website' as const,
        altAr,
        altEn,
        sha256,
      }),
    ),
  );

describe('the content of the website', () => {
  it('is complete in both languages right after the seed', async () => {
    for (const language of LANGUAGES) {
      const site = await read(`language=${language}`);
      expect(site).toMatchObject({ language, template: 'a', hiddenSections: [] });
      expect(site.services).toHaveLength(9);
      expect(site.categories).toHaveLength(4);
      expect(site.brands).toHaveLength(4);
      expect(site.seo.title).toBeTruthy();
      // Placeholders never reach visitors
      expect(JSON.stringify(site)).not.toMatch(/\[[^\]"{]*(primeiis|street|000|شارع)/i);
    }
  });

  it('refuses an unknown language', async () => {
    await request(createTestApp()).get('/v1/site?language=fr').expect(422);
  });

  it('leaves out drafts, deleted rows and hidden links', async () => {
    const { db } = connection;
    const before = await read();
    const [service, category, brand, link] = [
      before.services[0],
      before.categories[0],
      before.brands[0],
      before.social[0],
    ];
    if (!service || !category || !brand || !link) throw new Error('The seed is empty');
    await db.update(services).set({ status: 'draft' }).where(eq(services.id, service.id));
    await db
      .update(productCategories)
      .set({ deletedAt: new Date() })
      .where(eq(productCategories.id, category.id));
    await db
      .update(equipmentBrands)
      .set({ status: 'draft' })
      .where(eq(equipmentBrands.id, brand.id));
    await db
      .update(socialLinks)
      .set({ isVisible: false })
      .where(eq(socialLinks.platform, link.platform));
    await db
      .update(contentSections)
      .set({ isVisible: false })
      .where(eq(contentSections.key, 'brands'));

    const after = await read();
    expect(after.services).toEqual(before.services.slice(1));
    expect(after.categories).toEqual(before.categories.slice(1));
    expect(after.brands).toEqual(before.brands.slice(1));
    expect(after.social).toEqual(before.social.slice(1));
    expect(after.hiddenSections).toEqual(['brands']);
  });

  it('shows pictures, and does without them when they are missing', async () => {
    const { db } = connection;
    await db.run(sql`update website_settings set active_template_id = 'b'`);
    const without = await read();
    expect(without.pictures).toEqual({});
    expect(without.frames).toEqual([]);

    await addPictures();
    const withAll = await read('language=ar');
    expect(withAll.pictures.hero?.url).toMatch(/^http:\/\/files\.test\//);
    expect(withAll.frames).toHaveLength(24);

    // One missing step would make the motor jump
    await db
      .update(mediaAssets)
      .set({ deletedAt: new Date() })
      .where(eq(mediaAssets.id, 'motor-frame-05'));
    expect((await read()).frames).toEqual([]);
  });

  it('falls back to template A for a template that does not exist', async () => {
    const { db } = connection;
    await db.run(sql`pragma foreign_keys = off`);
    await db.run(sql`pragma ignore_check_constraints = on`);
    await db.run(sql`update website_settings set active_template_id = 'z'`);
    expect((await read()).template).toBe('a');
    expect(logLines.join('')).toContain('unknown website template');
  });

  it('uses the approved texts when the stored ones are damaged', async () => {
    const { heroTitle } = (await read()).presentation;
    await connection.db.update(websiteTemplateConfigs).set({ presentation: { en: 5 } as never });
    expect((await read()).presentation.heroTitle).toBe(heroTitle);
    expect(logLines.join('')).toContain('damaged');
  });

  it('shows changed company details in the next answer', async () => {
    await connection.db.update(companySettings).set({ phone: '+20223456789' });
    expect((await read()).company.phone).toBe('+20223456789');
  });
});

async function signIn(role: RoleKey, app = createTestApp()) {
  await connection.db
    .insert(adminUsers)
    .values({
      id: `user-${role}`,
      email: `${role}@example.com`,
      name: `Test ${role}`,
      roleId: `role-${role}`,
      passwordHash: await hashPassword(PASSWORD),
    })
    .onConflictDoNothing();
  const agent = request.agent(app).set(CLIENT_HEADER, 'web');
  await agent
    .post('/v1/auth/login')
    .send({ email: `${role}@example.com`, password: PASSWORD })
    .expect(204);
  return agent;
}
type Agent = Awaited<ReturnType<typeof signIn>>;
const activate = (agent: Agent, current: TemplateId, template: TemplateId) =>
  agent.post('/v1/website/activate').send({ current, template });

describe('previews', () => {
  const linkTo = async (agent: Agent, template: TemplateId) =>
    previewLinkSchema.parse(
      (await agent.post('/v1/website/preview-links').send({ template }).expect(200)).body,
    ).token;
  const show = (token: string, app = createTestApp()) =>
    request(app).get('/v1/site/preview').query({ language: 'ar', token });

  it('show the same content in all three templates and activate none', async () => {
    const agent = await signIn('owner');
    const sites = [];
    for (const template of TEMPLATE_IDS) {
      // Whoever has the link needs no account
      const { body } = await show(await linkTo(agent, template)).expect(200);
      const site = siteSnapshotSchema.parse(body);
      expect(site.template).toBe(template);
      const { language, company, services, categories, brands, texts, seo } = site;
      sites.push({ language, company, services, categories, brands, texts, seo });
    }
    expect(sites[1]).toEqual(sites[0]);
    expect(sites[2]).toEqual(sites[0]);
    expect((await read()).template).toBe('a');
    expect(await connection.db.select().from(templateActivations)).toEqual([]);
  });

  it('end after 30 minutes, and cannot be changed', async () => {
    const token = await linkTo(await signIn('owner'), 'b');
    const [, mode = '', expires = '', signature = ''] = token.split('.');
    await show(`c.${mode}.${expires}.${signature}`).expect(403);
    await show(`b.${mode}.${Number(expires) + 1}.${signature}`).expect(403);
    await show(`b.${mode}.${expires}.`).expect(403);
    await show('nonsense').expect(403);
    await show(token).expect(200);
    const now = vi.spyOn(Date, 'now').mockReturnValue(Number(expires) + 1);
    try {
      await show(token).expect(403);
    } finally {
      now.mockRestore();
    }
  });
});

describe('switching the template', () => {
  const statusOf = async (agent: Agent) =>
    websiteStatusSchema.parse((await agent.get('/v1/website').expect(200)).body);
  /** What a visitor gets, straight from the storage. */
  async function page(store: ObjectStore, language = 'en') {
    const { version } = JSON.parse((await store.read('site', 'current.json')) ?? '{}');
    return store.read('site', `v/${version}/${language}/index.html`);
  }
  async function started(options: Parameters<typeof createTestApp>[0] = {}) {
    const app = createTestApp({ renderer: createRenderer(), ...options });
    app.website.start();
    await app.website.settled();
    return app;
  }
  const revisions = () => connection.db.select().from(publishedSnapshots);

  it('publishes the first version by itself', async () => {
    const app = await started();
    expect(await page(app.store)).toMatch(/^build1 a /);
    expect(await revisions()).toHaveLength(1);
    expect(await statusOf(await signIn('owner', app))).toMatchObject({
      active: 'a',
      previous: null,
      hasChanges: false,
      isLive: true,
      history: [],
    });
  });

  it('goes A, B, C, A without touching the content', async () => {
    const app = await started();
    const agent = await signIn('owner', app);
    const before = await revisions();
    const order = ['b', 'c', 'a'] as const;
    let current: TemplateId = 'a';
    for (const template of order) {
      const { body } = await activate(agent, current, template).expect(200);
      expect(body).toMatchObject({ active: template, previous: current, isLive: true });
      expect(await page(app.store)).toMatch(new RegExp(`^build1 ${template} `));
      expect(await page(app.store, 'ar')).toMatch(new RegExp(`^build1 ${template} `));
      current = template;
    }
    expect(await revisions()).toEqual(before);

    const { history } = await statusOf(agent);
    expect(history.map(({ from, to, reason }) => `${from} ${to} ${reason}`)).toEqual([
      'c a activate',
      'b c activate',
      'a b activate',
    ]);
    expect(history[0]?.actorName).toBe('Test owner');
    const log = await connection.db.select().from(auditLogs);
    expect(log.filter(({ action }) => action === 'template.activated')).toHaveLength(3);
  });

  it('goes back to the template before', async () => {
    const app = await started();
    const agent = await signIn('owner', app);
    await agent.post('/v1/website/restore').send({ current: 'a' }).expect(409);
    await activate(agent, 'a', 'c').expect(200);
    const { body } = await agent.post('/v1/website/restore').send({ current: 'c' }).expect(200);
    expect(body).toMatchObject({ active: 'a', previous: 'c' });
    expect(body.history[0]).toMatchObject({ from: 'c', to: 'a', reason: 'restore' });
    expect(await page(app.store)).toMatch(/^build1 a /);
  });

  it('survives a restart and follows a new build', async () => {
    const first = await started();
    await activate(await signIn('owner', first), 'a', 'b').expect(200);
    const pointer = await first.store.read('site', 'current.json');

    const second = await started();
    expect(await second.store.read('site', 'current.json')).toBe(pointer);
    const third = await started({ renderer: createRenderer('build2') });
    expect(await page(third.store)).toMatch(/^build2 b /);
    expect(await connection.db.select().from(templateActivations)).toHaveLength(1);
  });

  it('is refused for people without the right, and for outdated screens', async () => {
    const app = await started();
    await request(app).get('/v1/website').expect(401);
    await (await signIn('sales', app)).get('/v1/website').expect(403);
    for (const role of ['editor', 'sales'] as const) {
      const agent = await signIn(role, app);
      await activate(agent, 'a', 'b').expect(403);
      await agent.post('/v1/website/restore').send({ current: 'a' }).expect(403);
      // Editors look at their own changes before they publish them
      await agent
        .post('/v1/website/preview-links')
        .send({ template: 'b' })
        .expect(role === 'editor' ? 200 : 403);
    }
    const owner = await signIn('owner', app);
    await activate(owner, 'c', 'b').expect(409);
    await owner.post('/v1/website/activate').send({ current: 'a', template: 'z' }).expect(422);
    expect((await statusOf(owner)).active).toBe('a');
  });

  it('lets only one of two people win', async () => {
    const app = await started();
    const agent = await signIn('owner', app);
    const answers = await Promise.all([activate(agent, 'a', 'b'), activate(agent, 'a', 'c')]);
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(await connection.db.select().from(templateActivations)).toHaveLength(1);
  });

  it('notices another server that was faster', async () => {
    const other = await signIn('owner', await started());
    const renderer = createRenderer();
    const draw = renderer.renderSite;
    const agent = await signIn('owner', await started({ renderer }));
    renderer.renderSite = async (...args) => {
      await activate(other, 'a', 'c').expect(200);
      return draw(...args);
    };
    await activate(agent, 'a', 'b').expect(409);
    expect((await statusOf(agent)).active).toBe('c');
    expect(await connection.db.select().from(templateActivations)).toHaveLength(1);
  });

  it('shows the new version only when every page is stored', async () => {
    const store = createTestStore();
    let hold: Promise<void> | null = null;
    const app = await started({
      store: {
        ...store,
        put: async (bucket, file) => {
          if (file.key.endsWith('en/index.html')) await hold;
          await store.put(bucket, file);
        },
      },
    });
    const agent = await signIn('owner', app);
    let release = () => {};
    hold = new Promise((resolve) => (release = resolve));
    const answer = activate(agent, 'a', 'b').then(({ status }) => status);
    await vi.waitFor(async () => {
      const keys = (await store.list('site')).map(({ key }) => key);
      expect(keys.some((key) => /^v\/2-b-.*ar\/index\.html$/.test(key))).toBe(true);
    });
    expect(await page(store)).toMatch(/^build1 a /);
    release();
    expect(await answer).toBe(200);
    expect(await page(store)).toMatch(/^build1 b /);
    expect(await page(store, 'ar')).toMatch(/^build1 b /);
  });

  it('never publishes edits because a publication is damaged', async () => {
    const app = await started();
    const agent = await signIn('owner', app);
    const { db } = connection;
    await db.update(companySettings).set({ phone: '+20223456789' });
    await agent.post('/v1/website/publish').expect(204);
    await db.update(companySettings).set({ phone: '+20299999999' });
    const damage = (revision: number) =>
      db
        .update(publishedSnapshots)
        .set({ content: {} })
        .where(eq(publishedSnapshots.revision, revision));
    const phone = async () => (await read()).company.phone;

    // The one before is old, but someone published it
    await damage(2);
    expect(await phone()).toBeNull();
    await damage(1);
    await request(app).get('/v1/site?language=en').expect(500);
    await started();
    expect(await revisions()).toHaveLength(2);
    // The finished pages stay, and a person can publish again
    expect(await page(app.store)).toMatch(/^build1 a /);
    expect(await statusOf(agent)).toMatchObject({ hasChanges: true });
    await agent.post('/v1/website/publish').expect(204);
    expect(await phone()).toBe('+20299999999');
  });

  it('changes nothing when a page cannot be drawn', async () => {
    const renderer = createRenderer();
    const app = await started({ renderer });
    const agent = await signIn('owner', app);
    renderer.renderSite = async () => {
      throw new Error('broken template');
    };
    await activate(agent, 'a', 'b').expect(500);
    expect(await statusOf(agent)).toMatchObject({ active: 'a', isLive: true, history: [] });
    expect(await page(app.store)).toMatch(/^build1 a /);
  });

  it('keeps the decision when the last step fails, and repairs it later', async () => {
    const store = createTestStore();
    let isBroken = false;
    const app = await started({
      store: {
        ...store,
        put: async (bucket, file) => {
          if (isBroken && file.key === 'current.json') throw new Error('storage is down');
          await store.put(bucket, file);
        },
      },
    });
    const agent = await signIn('owner', app);
    isBroken = true;
    const { body } = await activate(agent, 'a', 'b').expect(200);
    expect(body).toMatchObject({ active: 'b', isLive: false });
    expect(await page(store)).toMatch(/^build1 a /);

    isBroken = false;
    app.website.start();
    await app.website.settled();
    expect((await statusOf(agent)).isLive).toBe(true);
    expect(await page(store)).toMatch(/^build1 b /);
  });

  it('shows edited content only after publishing it', async () => {
    const app = await started();
    const agent = await signIn('owner', app);
    const phone = () =>
      request(app)
        .get('/v1/site?language=en')
        .then(({ body }) => body.company.phone);
    await connection.db.update(companySettings).set({ phone: '+20223456789' });
    expect(await phone()).toBeNull();
    expect((await statusOf(agent)).hasChanges).toBe(true);
    // Another template is no reason to publish unfinished work
    await activate(agent, 'a', 'b').expect(200);
    expect(await phone()).toBeNull();

    await agent.post('/v1/website/publish').expect(204);
    expect(await phone()).toBe('+20223456789');
    expect((await statusOf(agent)).hasChanges).toBe(false);
    // Publishing twice makes no second version
    await agent.post('/v1/website/publish').expect(204);
    expect(await revisions()).toHaveLength(2);
  });

  it('keeps only the newest versions in the storage', async () => {
    const app = await started();
    const agent = await signIn('owner', app);
    let current: TemplateId = 'a';
    for (const template of ['b', 'a', 'b', 'a', 'b', 'a'] as const) {
      await activate(agent, current, template).expect(200);
      current = template;
    }
    const files = await app.store.list('site');
    const versions = new Set(files.map(({ key }) => key.split('/')[1]).filter(Boolean));
    expect(versions.size).toBe(5);
    expect(await page(app.store)).toMatch(/^build1 a /);
  });

  it('protects pictures that visitors still see', async () => {
    await addPictures();
    const app = await started();
    const { db } = connection;
    await db.update(websiteTemplateConfigs).set({ presentation: {} });
    await db.delete(mediaUsages);
    // The approved texts name the same picture, so the next publication needs another reason to go
    await db.update(mediaAssets).set({ deletedAt: new Date() });
    const tables = async (id: string) => (await findUses(db, id)).map(({ table }) => table);
    expect(await tables('picture-motor-light')).toEqual(['published_snapshots']);
    expect(await tables('not-published')).toEqual([]);

    // Some visitors still get the version before
    await (await signIn('owner', app)).post('/v1/website/publish').expect(204);
    expect(await tables('picture-motor-light')).toEqual(['published_snapshots']);
    const now = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 11 * 60_000);
    expect(await tables('picture-motor-light')).toEqual([]);
    now.mockRestore();
  });
});
