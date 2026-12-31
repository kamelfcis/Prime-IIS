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
  mediaUsages,
  runMigrations,
  seedBase,
  services,
  type Connection,
} from '@prime/database';
import {
  CLIENT_HEADER,
  companySchema,
  contentSectionsSchema,
  ITEM_KINDS,
  ITEM_PAGE_SIZE,
  itemPageSchema,
  overviewSchema,
  previewLinkSchema,
  SECTION_IDS,
  seoSchema,
  siteSnapshotSchema,
  storedItemSchema,
  TEMPLATE_IDS,
  templateContentSchema,
  type ItemKind,
  type RoleKey,
  type SectionId,
  type TemplateContent,
  type TemplateId,
} from '@prime/shared';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { createLogger } from '../src/logger';
import { createModules } from '../src/modules';
import { hashPassword } from '../src/modules/auth/passwords';
import { createStore } from '../src/storage';

const PASSWORD = 'violet kettle orbit';
let folder = '';
let connection: Connection;
let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  folder = mkdtempSync(path.join(tmpdir(), 'prime-content-'));
  connection = await connect({ url: pathToFileURL(path.join(folder, 'content.db')).href });
  await runMigrations(connection);
  await seedBase(connection);
  const logger = createLogger('silent');
  const modules = createModules({
    db: connection.db,
    store: createStore({
      kind: 'local',
      folder: path.join(folder, 'files'),
      baseUrl: 'http://files.test',
    }),
    renderer: null,
    logger,
    hashSecret: 'x'.repeat(32),
    secureCookie: false,
  });
  app = createApp({ config: { webOrigins: [] }, logger, ...modules });
});
afterEach(() => {
  connection.close();
  try {
    rmSync(folder, { recursive: true, force: true });
  } catch {
    // Windows can still hold the file for a moment. It is in the temporary folder
  }
});

async function signIn(role: RoleKey) {
  const email = `${role}@example.com`;
  await connection.db
    .insert(adminUsers)
    .values({
      id: `user-${role}`,
      email,
      name: `Test ${role}`,
      roleId: `role-${role}`,
      passwordHash: await hashPassword(PASSWORD),
    })
    .onConflictDoNothing();
  const agent = request.agent(app).set(CLIENT_HEADER, 'web');
  await agent.post('/v1/auth/login').send({ email, password: PASSWORD }).expect(204);
  return agent;
}
type Agent = Awaited<ReturnType<typeof signIn>>;

const list = async <K extends ItemKind>(agent: Agent, kind: K, query = '') =>
  itemPageSchema(kind).parse((await agent.get(`/v1/content/${kind}?${query}`).expect(200)).body);
const add = async <K extends ItemKind>(agent: Agent, kind: K, body: object) =>
  storedItemSchema(kind).parse(
    (await agent.post(`/v1/content/${kind}`).send(body).expect(201)).body,
  );
const fieldsOf = (response: { body: { error: { fields?: object } } }) => response.body.error.fields;
const actions = async () =>
  (await connection.db.select().from(auditLogs).orderBy(auditLogs.createdAt, auditLogs.id))
    .filter(({ action }) => /^(content|settings)/.test(action))
    .map(({ action, summary, changes }) => ({ action, summary, changes }));

const addPicture = (id: string, more: Partial<typeof mediaAssets.$inferInsert> = {}) =>
  connection.db.insert(mediaAssets).values({
    id,
    visibility: 'public',
    objectKey: `website/${id}/x/1600.webp`,
    originalFilename: `${id}.webp`,
    mimeType: 'image/webp',
    sizeBytes: 1000,
    width: 1600,
    height: 1000,
    altAr: 'صورة',
    altEn: 'Picture',
    sha256: id.padEnd(64, '0'),
    ...more,
  });
const live = async (language = 'en') =>
  siteSnapshotSchema.parse((await request(app).get(`/v1/site?language=${language}`)).body);
/** What the unpublished version of a template would show. */
async function draft(agent: Agent, template: TemplateId = 'a', language = 'en') {
  const { body } = await agent
    .post('/v1/website/preview-links')
    .send({ template, draft: true })
    .expect(200);
  const { token } = previewLinkSchema.parse(body);
  const answer = await request(app).get('/v1/site/preview').query({ language, token }).expect(200);
  return siteSnapshotSchema.parse(answer.body);
}

const SERVICE = {
  nameAr: 'خدمة جديدة',
  nameEn: 'Panel building',
  descriptionAr: 'لوحات',
  descriptionEn: 'Panels',
  availability: 'core',
  mediaId: null,
};
const BLANKS = {
  services: SERVICE,
  categories: { nameAr: 'كابلات', nameEn: 'Cables', quoteNeedsEn: [' Length ', '', 'Voltage'] },
  brands: { name: 'Rockwell' },
  products: { nameAr: 'محرك', nameEn: 'Motor 5 kW', categoryId: 'category-electrical-motors' },
  social: { label: 'Facebook', url: 'https://facebook.com/primeiis' },
} as const;

describe('lists of the website', () => {
  it.each(ITEM_KINDS)('%s: add, change, show, hide and delete', async (kind) => {
    const agent = await signIn('owner');
    const before = (await list(agent, kind)).total;
    const added = await add(agent, kind, BLANKS[kind]);
    // Nothing half finished reaches the next publication
    expect(added.status).toBe('draft');
    expect(added.values).toMatchObject(
      kind === 'categories' ? { quoteNeedsEn: ['Length', 'Voltage'] } : BLANKS[kind],
    );

    const at = `/v1/content/${kind}/${added.id}`;
    expect((await agent.get(at).expect(200)).body).toEqual(added);
    const name = kind === 'brands' ? 'name' : kind === 'social' ? 'label' : 'nameEn';
    const changed = storedItemSchema(kind).parse(
      (
        await agent
          .put(at)
          .send({ ...added.values, [name]: 'Another name', seenAt: added.updatedAt })
          .expect(200)
      ).body,
    );
    expect(changed.values).toEqual({ ...added.values, [name]: 'Another name' });
    expect(changed.updatedAt > added.updatedAt).toBe(true);

    await agent.patch(`${at}/status`).send({ status: 'published' }).expect(200);
    expect((await list(agent, kind, 'status=published&q=another')).items).toHaveLength(1);
    await agent.patch(`${at}/status`).send({ status: 'draft' }).expect(200);
    expect((await list(agent, kind, 'status=draft&q=another')).items).toHaveLength(1);

    await agent.delete(at).expect(204);
    expect((await list(agent, kind)).total).toBe(before);
    await agent.delete(at).expect(404);
    expect((await actions()).map(({ action }) => action)).toEqual([
      'content.created',
      'content.updated',
      'content.updated',
      'content.updated',
      'content.deleted',
    ]);
  });

  it('are closed for everyone without the right', async () => {
    const [guest, sales, editor] = [request(app), await signIn('sales'), await signIn('editor')];
    for (const kind of ITEM_KINDS) {
      await guest.get(`/v1/content/${kind}`).expect(401);
      const editorMay = kind !== 'social';
      for (const [agent, may] of [
        [sales, false],
        [editor, editorMay],
      ] as const) {
        const at = `/v1/content/${kind}`;
        await agent.get(at).expect(may ? 200 : 403);
        if (may) continue;
        await agent.get(`${at}/x`).expect(403);
        await agent.post(at).send(BLANKS[kind]).expect(403);
        await agent.put(`${at}/x`).send(BLANKS[kind]).expect(403);
        await agent.patch(`${at}/x/status`).send({ status: 'draft' }).expect(403);
        await agent.post(`${at}/x/move`).send({ direction: 'up' }).expect(403);
        await agent.delete(`${at}/x`).expect(403);
      }
    }
    for (const at of ['/v1/content/sections', '/v1/content/templates/a']) {
      await guest.get(at).expect(401);
      await sales.get(at).expect(403);
      await editor.get(at).expect(200);
    }
    for (const at of ['/v1/settings/company', '/v1/settings/seo']) {
      await guest.get(at).expect(401);
      await editor.get(at).expect(403);
      await editor.put(at).send({}).expect(403);
    }
  });

  it('do not overwrite what someone else changed', async () => {
    const agent = await signIn('owner');
    const [first] = (await list(agent, 'services')).items;
    if (!first) throw new Error('The seed is empty');
    const save = (nameEn: string) =>
      agent
        .put(`/v1/content/services/${first.id}`)
        .send({ ...first.values, nameEn, seenAt: first.updatedAt });
    await save('One').expect(200);
    const refused = await save('Two').expect(409);
    expect(refused.body.error.code).toBe('conflict');
    expect((await list(agent, 'services')).items[0]?.values.nameEn).toBe('One');
  });

  it('name the fields that are wrong', async () => {
    const agent = await signIn('owner');
    const post = async (kind: ItemKind, body: object) =>
      fieldsOf(await agent.post(`/v1/content/${kind}`).send(body).expect(422));
    expect(await post('services', { ...SERVICE, nameAr: ' ', nameEn: 'x'.repeat(121) })).toEqual({
      nameAr: 'required',
      nameEn: 'too_long',
    });
    expect(await post('services', { ...SERVICE, mediaId: 'gone' })).toEqual({ mediaId: 'missing' });
    expect(await post('brands', { name: 'siemens' })).toEqual({ name: 'name_taken' });
    expect(await post('products', { ...BLANKS.products, categoryId: 'gone' })).toEqual({
      categoryId: 'missing',
    });
    expect(await post('products', { ...BLANKS.products, brandId: 'gone' })).toEqual({
      brandId: 'missing',
    });
    for (const url of [
      'javascript://a.b/%0aalert(1)',
      'https://example.com:bad',
      'facebook.com/x',
      'data:text/html,x.y',
    ]) {
      expect(await post('social', { label: 'X', url })).toEqual({ url: 'invalid_url' });
    }
  });

  it('allow a brand logo only with a noted permission', async () => {
    const agent = await signIn('owner');
    await addPicture('abb-logo');
    await addPicture('private-file', { visibility: 'private' });
    const body = { name: 'Rockwell', mediaId: 'abb-logo' };
    const refused = await agent.post('/v1/content/brands').send(body).expect(422);
    expect(fieldsOf(refused)).toEqual({ logoPermissionRef: 'permission_needed' });
    const secret = { ...body, mediaId: 'private-file', logoPermissionRef: 'Email' };
    expect(fieldsOf(await agent.post('/v1/content/brands').send(secret).expect(422))).toEqual({
      mediaId: 'missing',
    });

    const brand = await add(agent, 'brands', { ...body, logoPermissionRef: 'Email of 3 May' });
    expect(brand.picture?.id).toBe('abb-logo');
    await agent.patch(`/v1/content/brands/${brand.id}/status`).send({ status: 'published' });
    const site = await draft(agent);
    expect(site.brands.find(({ name }) => name === 'Rockwell')?.logo?.url).toContain('abb-logo');
    // Notes of the office never reach visitors
    expect(JSON.stringify(site)).not.toContain('Email of 3 May');

    // The logo stays in the dashboard while the website shows the name
    const at = `/v1/content/brands/${brand.id}`;
    const { values, updatedAt } = (await agent.get(at).expect(200)).body as typeof brand;
    await agent
      .put(at)
      .send({ ...values, logoShown: false, seenAt: updatedAt })
      .expect(200);
    const named = await draft(agent);
    expect(named.brands.find(({ name }) => name === 'Rockwell')).toMatchObject({ logo: null });
  });

  it('keep categories and brands that products still use', async () => {
    const agent = await signIn('owner');
    const product = await add(agent, 'products', { ...BLANKS.products, brandId: 'brand-abb' });
    for (const at of ['categories/category-electrical-motors', 'brands/brand-abb']) {
      const refused = await agent.delete(`/v1/content/${at}`).expect(409);
      expect(fieldsOf(refused)).toEqual({ id: 'in_use' });
    }
    await agent.delete(`/v1/content/products/${product.id}`).expect(204);
    await agent.delete('/v1/content/brands/brand-abb').expect(204);
    await agent.delete('/v1/content/categories/category-electrical-motors').expect(204);
  });

  it('change their order one step at a time', async () => {
    const agent = await signIn('owner');
    const names = async () =>
      (await list(agent, 'brands')).items.map(({ values }) => values.name).join();
    const before = (await list(agent, 'brands')).items;
    const move = (index: number, direction: string) =>
      agent.post(`/v1/content/brands/${before[index]?.id}/move`).send({ direction }).expect(204);
    expect(await names()).toBe('ABB,Siemens,Schneider Electric,OMRON');
    await move(2, 'up');
    expect(await names()).toBe('ABB,Schneider Electric,Siemens,OMRON');
    // Already at the end
    await move(0, 'up');
    await move(3, 'down');
    expect(await names()).toBe('ABB,Schneider Electric,Siemens,OMRON');
    expect((await draft(agent)).brands.map(({ name }) => name).join()).toBe(await names());
    // An open form of a moved entry can still be saved
    const now = (await list(agent, 'brands')).items;
    expect(now.find(({ id }) => id === before[2]?.id)?.updatedAt).toBe(before[2]?.updatedAt);
    await agent.post('/v1/content/brands/gone/move').send({ direction: 'up' }).expect(404);
  });

  it('find text as it was typed, page by page', async () => {
    const agent = await signIn('owner');
    await add(agent, 'services', { ...SERVICE, nameEn: '100% tested_panels' });
    const found = async (q: string) =>
      (await list(agent, 'services', `q=${encodeURIComponent(q)}`)).total;
    expect(await found('100%')).toBe(1);
    expect(await found('0%t')).toBe(0);
    expect(await found('tested_p')).toBe(1);
    expect(await found('tested-p')).toBe(0);
    expect(await found('لوحات')).toBe(1);

    await connection.db.insert(services).values(
      Array.from({ length: ITEM_PAGE_SIZE }, (_, index) => ({
        id: `many-${index}`,
        slug: `many-${index}`,
        nameAr: 'كتير',
        nameEn: `Many ${index}`,
        descriptionAr: '',
        descriptionEn: '',
        availability: 'core' as const,
        position: 100 + index,
      })),
    );
    const first = await list(agent, 'services', 'q=many');
    expect([first.items.length, first.total]).toEqual([ITEM_PAGE_SIZE, ITEM_PAGE_SIZE]);
    expect((await list(agent, 'services', 'page=2')).items).toHaveLength(10);
  });

  it('give every new entry an address of its own', async () => {
    const agent = await signIn('owner');
    for (const nameEn of ['Panel building', 'Panel Building!', '؟؟']) {
      await add(agent, 'services', { ...SERVICE, nameEn });
    }
    const rows = await connection.db.select({ slug: services.slug }).from(services);
    expect(rows.map(({ slug }) => slug)).toEqual(
      expect.arrayContaining(['panel-building', 'panel-building-2', 'item']),
    );
  });
});

describe('from the dashboard to visitors', () => {
  it('a new service appears in every template, but only after publishing', async () => {
    const agent = await signIn('editor');
    await addPicture('panel');
    await agent.post('/v1/website/publish').expect(204);
    const { id } = await add(agent, 'services', { ...SERVICE, mediaId: 'panel' });
    const has = (site: { services: { name: string }[] }) =>
      site.services.some(({ name }) => name === 'Panel building');
    expect(has(await draft(agent))).toBe(false);
    await agent.patch(`/v1/content/services/${id}/status`).send({ status: 'published' });
    for (const template of TEMPLATE_IDS) expect(has(await draft(agent, template))).toBe(true);
    expect(has(await live())).toBe(false);

    await agent.post('/v1/website/publish').expect(204);
    const site = await live();
    expect(has(site)).toBe(true);
    expect(site.services.at(-1)?.picture?.url).toContain('panel');
    expect((await live('ar')).services.at(-1)?.name).toBe('خدمة جديدة');
  });

  it('a normal preview link does not show drafts', async () => {
    const agent = await signIn('owner');
    await agent.post('/v1/website/publish').expect(204);
    await agent.patch('/v1/content/brands/brand-abb/status').send({ status: 'draft' }).expect(200);
    const { body } = await agent.post('/v1/website/preview-links').send({ template: 'b' });
    const { token } = previewLinkSchema.parse(body);
    const show = (query: string) =>
      request(app).get('/v1/site/preview').query({ language: 'en', token: query });
    expect(siteSnapshotSchema.parse((await show(token)).body).brands).toHaveLength(4);
    expect((await draft(agent, 'b')).brands).toHaveLength(3);
    // Nor can the link be turned into one that does
    const [, mode = ''] = token.split('.');
    const other = token.replace(`.${mode}.`, mode === 'draft' ? '.live.' : '.draft.');
    expect(other).not.toBe(token);
    await show(other).expect(403);
  });
});

describe('texts and sections', () => {
  const sections = async (agent: Agent) =>
    contentSectionsSchema.parse((await agent.get('/v1/content/sections').expect(200)).body)
      .sections;
  async function save(agent: Agent, id: SectionId, change: object) {
    const { isVisible, texts, updatedAt } = (await sections(agent)).find(
      (section) => section.id === id,
    )!;
    return agent
      .put(`/v1/content/sections/${id}`)
      .send({ isVisible, texts, seenAt: updatedAt, ...change });
  }

  it('change shared texts in both languages', async () => {
    const agent = await signIn('editor');
    expect((await sections(agent)).map(({ id }) => id)).toEqual(SECTION_IDS);
    const title = { ar: 'عنوان', en: 'Headline' };
    const quote = (await sections(agent)).find(({ id }) => id === 'home-quote')!;
    const answer = await save(agent, 'home-quote', { texts: { ...quote.texts, title } });
    expect(answer.status).toBe(200);
    expect((await draft(agent)).texts['quote.title']).toBe('Headline');
    expect((await draft(agent, 'c', 'ar')).texts['quote.title']).toBe('عنوان');

    const empty = await save(agent, 'home-quote', {
      texts: { ...quote.texts, title: { ar: '', en: 'x' } },
    });
    expect(empty.status).toBe(422);
    expect(fieldsOf(empty)).toEqual({ 'texts.title.ar': 'required' });
    expect((await save(agent, 'home-quote', { seenAt: quote.updatedAt })).status).toBe(409);
    await agent.put('/v1/content/sections/nothing').send({}).expect(404);
  });

  it('hide a section, but never the footer', async () => {
    const agent = await signIn('editor');
    expect((await save(agent, 'home-brands', { isVisible: false })).status).toBe(200);
    expect((await draft(agent)).hiddenSections).toEqual(['brands']);
    expect((await save(agent, 'home-footer', { isVisible: false })).status).toBe(422);
  });

  it('show the privacy page only when it is complete', async () => {
    const agent = await signIn('editor');
    expect((await draft(agent)).privacy).toBeNull();
    const half = { body: { ar: '', en: 'We keep your request.' } };
    expect((await save(agent, 'privacy-policy', { isVisible: true, texts: half })).status).toBe(
      422,
    );
    const both = { body: { ar: 'نحفظ طلبك.', en: 'We keep your request.' } };
    expect((await save(agent, 'privacy-policy', { texts: both })).status).toBe(200);
    expect((await draft(agent)).privacy).toBeNull();
    expect((await save(agent, 'privacy-policy', { isVisible: true })).status).toBe(200);
    expect((await draft(agent, 'a', 'ar')).privacy).toBe('نحفظ طلبك.');
  });

  const template = async (agent: Agent, id: TemplateId) =>
    templateContentSchema.parse((await agent.get(`/v1/content/templates/${id}`).expect(200)).body);
  const saveTemplate = (agent: Agent, content: TemplateContent, change: object) =>
    agent.put(`/v1/content/templates/${content.id}`).send({
      ...content,
      pictures: Object.fromEntries(
        Object.entries(content.pictures).map(([place, picture]) => [place, picture?.id ?? null]),
      ),
      seenAt: content.updatedAt,
      ...change,
    });

  it.each(TEMPLATE_IDS)('template %s: texts, order and nothing in the others', async (id) => {
    const agent = await signIn('editor');
    const content = await template(agent, id);
    const others = TEMPLATE_IDS.filter((other) => other !== id);
    const before = await Promise.all(others.map((other) => template(agent, other)));
    const order = [...content.order].reverse();
    await saveTemplate(agent, content, {
      en: { ...content.en, heroTitle: 'New headline' },
      order,
    }).expect(200);
    const site = await draft(agent, id);
    expect(site.presentation.heroTitle).toBe('New headline');
    expect(site.sectionOrder).toEqual(order);
    expect(await Promise.all(others.map((other) => template(agent, other)))).toEqual(before);
    await saveTemplate(agent, content, {}).expect(409);
  });

  it('refuse a template without a text or with a broken order', async () => {
    const agent = await signIn('editor');
    const content = await template(agent, 'b');
    const en = { ...content.en, heroTitle: undefined };
    await saveTemplate(agent, content, { en }).expect(422);
    const parts = (content.ar.parts as object[]).slice(1);
    // The motor has exactly as many steps as texts
    await saveTemplate(agent, content, { ar: { ...content.ar, parts } }).expect(422);
    const [first = 'products'] = content.order;
    await saveTemplate(agent, content, { order: content.order.slice(1) }).expect(422);
    await saveTemplate(agent, content, {
      order: [first, ...content.order.slice(0, -1)],
    }).expect(422);
  });

  it('note where a template uses a picture, so nobody deletes it', async () => {
    const agent = await signIn('owner');
    await addPicture('factory');
    const content = await template(agent, 'a');
    const missing = await saveTemplate(agent, content, { pictures: { hero: 'gone' } }).expect(422);
    expect(fieldsOf(missing)).toEqual({ 'pictures.hero': 'missing' });
    await saveTemplate(agent, content, { pictures: { hero: 'factory' } }).expect(200);
    expect((await draft(agent)).pictures.hero?.url).toContain('factory');
    const uses = () =>
      connection.db.select().from(mediaUsages).where(eq(mediaUsages.mediaId, 'factory'));
    expect(await uses()).toHaveLength(1);
    await agent.delete('/v1/media/factory').expect(409);

    await saveTemplate(agent, await template(agent, 'a'), { pictures: { hero: null } }).expect(200);
    expect(await uses()).toEqual([]);
    await agent.delete('/v1/media/factory').expect(204);
  });
});

describe('settings', () => {
  const company = async (agent: Agent) =>
    companySchema.parse((await agent.get('/v1/settings/company').expect(200)).body);

  it('feed the website, and leave out what is empty', async () => {
    const agent = await signIn('owner');
    const { values, updatedAt } = await company(agent);
    const body = {
      ...values,
      phone: '+20 2 2345-6789',
      email: 'Info@PrimeIIS.com',
      addressAr: '  ',
      quoteTaxPercent: 14.5,
      seenAt: updatedAt,
    };
    const saved = companySchema.parse(
      (await agent.put('/v1/settings/company').send(body).expect(200)).body,
    );
    expect(saved.values).toMatchObject({ phone: '+20223456789', addressAr: null });
    const [row] = await connection.db.select().from(companySettings);
    expect(row?.quoteTaxBp).toBe(1450);
    const site = await draft(agent, 'a', 'ar');
    expect(site.company).toMatchObject({ phone: '+20223456789', address: null });
    // Terms of quotations are not for everyone
    expect(JSON.stringify(site)).not.toContain('1450');
    expect((await actions()).at(-1)).toMatchObject({
      action: 'settings.updated',
      changes: { fields: expect.arrayContaining(['phone', 'quoteTaxBp']) },
    });
    await agent.put('/v1/settings/company').send(body).expect(409);
  });

  it('refuse wrong details', async () => {
    const agent = await signIn('owner');
    const { values, updatedAt } = await company(agent);
    const answer = await agent
      .put('/v1/settings/company')
      .send({
        ...values,
        name: '',
        phone: '0100 000 0000',
        email: 'x',
        website: 'https://www.primeiis.com/?ref=footer',
        // An empty field, which must not become "no tax"
        quoteTaxPercent: null,
        seenAt: updatedAt,
      })
      .expect(422);
    expect(Object.keys(fieldsOf(answer) ?? {}).sort()).toEqual([
      'email',
      'name',
      'phone',
      'quoteTaxPercent',
      'website',
    ]);
  });

  it('change what search engines show', async () => {
    const agent = await signIn('owner');
    await addPicture('share');
    const { values, updatedAt } = seoSchema.parse(
      (await agent.get('/v1/settings/seo').expect(200)).body,
    );
    const next = { ...values, en: { title: 'New title', description: 'New text' } };
    const saved = await agent
      .put('/v1/settings/seo')
      .send({ ...next, mediaId: 'share', seenAt: updatedAt })
      .expect(200);
    expect(seoSchema.parse(saved.body).picture?.id).toBe('share');
    expect((await draft(agent)).seo).toMatchObject({
      title: 'New title',
      description: 'New text',
      picture: { url: expect.stringContaining('share') },
    });
    expect((await draft(agent, 'a', 'ar')).seo.title).toBe(values.ar.title);
    await agent
      .put('/v1/settings/seo')
      .send({ ...next, seenAt: updatedAt })
      .expect(409);
  });
});

describe('the overview', () => {
  const overview = async (agent: Agent) =>
    overviewSchema.parse((await agent.get('/v1/overview').expect(200)).body);

  it('counts what is in the database', async () => {
    const agent = await signIn('owner');
    await addPicture('one');
    await addPicture('two', { deletedAt: new Date() });
    await addPicture('three', { visibility: 'private' });
    await connection.db.insert(inquiries).values(
      (['new', 'new', 'closed'] as const).map((status, index) => ({
        id: `request-${index}`,
        reference: `REQ-${index}`,
        need: 'part' as const,
        company: 'Factory',
        contactName: 'Someone',
        phone: '+20100000000',
        message: 'Motor',
        language: 'ar' as const,
        status,
      })),
    );
    await agent.delete('/v1/content/services/service-spare-parts').expect(204);
    await agent.patch('/v1/content/services/service-motor-maintenance/status').send({
      status: 'draft',
    });
    const numbers = await overview(agent);
    expect(numbers).toMatchObject({
      requests: { new: 2, total: 3 },
      quotations: { open: 0, total: 0, accepted: 0 },
      categories: { published: 4, total: 4 },
      pictures: { total: 1, bytes: 1000 },
      website: { active: 'a' },
    });
    expect(numbers.services?.total).toBe(8);
    expect(numbers.activity?.[0]?.actorName).toBe('Test owner');
  });

  it('shows each role only its own part', async () => {
    await request(app).get('/v1/overview').expect(401);
    const sales = await overview(await signIn('sales'));
    expect(sales.requests).not.toBeNull();
    expect([sales.services, sales.pictures, sales.website, sales.activity]).toEqual([
      null,
      null,
      null,
      null,
    ]);
    const editor = await overview(await signIn('editor'));
    expect(editor.services?.total).toBe(9);
    expect([editor.requests, editor.quotations, editor.activity]).toEqual([null, null, null]);
  });
});
