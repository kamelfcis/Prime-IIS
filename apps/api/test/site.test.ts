import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  adminUsers,
  companySettings,
  connect,
  contentSections,
  equipmentBrands,
  mediaAssets,
  productCategories,
  runMigrations,
  seedBase,
  services,
  socialLinks,
  websiteTemplateConfigs,
  type Connection,
} from '@prime/database';
import {
  CLIENT_HEADER,
  LANGUAGES,
  siteSnapshotSchema,
  TEMPLATE_IDS,
  type RoleKey,
  type SiteSnapshot,
} from '@prime/shared';
import { eq, sql } from 'drizzle-orm';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { APPROVED_ASSETS } from '../src/import-assets';
import { createLogger } from '../src/logger';
import { createModules } from '../src/modules';
import { hashPassword } from '../src/modules/auth/passwords';
import { createStore } from '../src/storage';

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

function createTestApp() {
  const modules = createModules({
    db: connection.db,
    store: createStore({
      kind: 'local',
      folder: path.join(folder, 'files'),
      baseUrl: 'http://files.test',
    }),
    hashSecret: 'x'.repeat(32),
    secureCookie: false,
  });
  const logger = createLogger('info', { write: (line) => void logLines.push(line) });
  return createApp({ config: { webOrigins: [] }, logger, ...modules });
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

describe('previews', () => {
  async function signIn(role: RoleKey) {
    await connection.db.insert(adminUsers).values({
      id: `user-${role}`,
      email: `${role}@example.com`,
      name: role,
      roleId: `role-${role}`,
      passwordHash: await hashPassword(PASSWORD),
    });
    const agent = request.agent(createTestApp());
    await agent
      .post('/v1/auth/login')
      .set(CLIENT_HEADER, 'web')
      .send({ email: `${role}@example.com`, password: PASSWORD })
      .expect((res) => expect(res.status).toBeLessThan(300));
    return agent;
  }

  it('shows the same content in all three templates and activates none', async () => {
    const agent = await signIn('owner');
    const sites = [];
    for (const template of TEMPLATE_IDS) {
      const { body } = await agent
        .get(`/v1/site/preview?language=ar&template=${template}`)
        .expect(200);
      const site = siteSnapshotSchema.parse(body);
      expect(site.template).toBe(template);
      const { language, company, services, categories, brands, texts, seo } = site;
      sites.push({ language, company, services, categories, brands, texts, seo });
    }
    expect(sites[1]).toEqual(sites[0]);
    expect(sites[2]).toEqual(sites[0]);
    expect((await read()).template).toBe('a');
  });

  it('are not for visitors or roles without the right', async () => {
    const address = '/v1/site/preview?language=ar&template=b';
    await request(createTestApp()).get(address).expect(401);
    await (await signIn('sales')).get(address).expect(403);
  });

  it('refuse an unknown template', async () => {
    const agent = await signIn('owner');
    await agent.get('/v1/site/preview?language=ar&template=z').expect(422);
  });
});
