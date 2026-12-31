import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import {
  auditLogs,
  backupDatabase,
  connect,
  copyDatabase,
  contentSections,
  contentTranslations,
  equipmentBrands,
  inquiries,
  mediaAssets,
  mediaUsages,
  pendingMigrations,
  quotationItems,
  quotations,
  sessions,
  resolveDatabaseUrl,
  roles,
  runMigrations,
  seedBase,
  seedSamples,
  services,
  socialLinks,
  adminUsers,
  transferContent,
  type Connection,
} from '../src/index';
import { databaseRules } from './rules';

const folder = mkdtempSync(path.join(tmpdir(), 'prime-db-'));
const file = (name: string) => pathToFileURL(path.join(folder, `${name}.db`)).href;
afterAll(() => {
  try {
    rmSync(folder, { recursive: true, force: true });
  } catch {
    // Windows keeps the closed files busy until the process ends. The system clears its temp folder
  }
});

databaseRules('local database', () => ({ url: file('rules') }));

const open: Connection[] = [];
async function ready(name: string): Promise<Connection> {
  const connection = await connect({ url: file(name) });
  open.push(connection);
  await runMigrations(connection);
  await seedBase(connection);
  return connection;
}
afterEach(() => open.splice(0).forEach((connection) => connection.close()));

describe('address of the local file', () => {
  it('does not depend on the current folder', () => {
    const here = process.cwd();
    const before = resolveDatabaseUrl('file:./apps/api/data/x.db');
    try {
      process.chdir(tmpdir());
      expect(resolveDatabaseUrl('file:./apps/api/data/x.db')).toBe(before);
    } finally {
      process.chdir(here);
    }
    expect(before).toMatch(/\/apps\/api\/data\/x\.db$/);
  });

  it.each(['libsql://x.turso.io?tls=0', 'http://x.turso.io', 'https://x.turso.io'])(
    'refuses the remote address %s',
    async (url) => {
      await expect(connect({ url, authToken: 'x' })).rejects.toThrow('must look like');
    },
  );

  it('leaves a Turso address alone', () => {
    expect(resolveDatabaseUrl('libsql://x.turso.io')).toBe('libsql://x.turso.io');
  });
});

describe('new database', () => {
  it('knows that it needs migrations', async () => {
    const connection = await connect({ url: file('empty') });
    open.push(connection);
    expect(await pendingMigrations(connection)).toEqual([
      '0000_initial',
      '0001_locks',
      '0002_temporary_passwords',
      '0003_email_payload',
      '0004_brand_logo_shown',
    ]);
  });
});

describe('sample data', () => {
  it('can be added twice', async () => {
    const c = await ready('samples');
    await seedSamples(c);
    await seedSamples(c);
    expect(await c.db.select().from(inquiries)).toHaveLength(2);
    expect(await c.db.select().from(quotationItems)).toHaveLength(1);
  });

  it('never goes to a remote database', async () => {
    const c = await ready('remote-like');
    await expect(seedSamples({ ...c, isLocal: false })).rejects.toThrow(
      'only for a local database',
    );
  });
});

describe('transfer', () => {
  const spare = eq(services.id, 'service-spare-parts');

  async function pair(name: string) {
    const source = await ready(`${name}-source`);
    const target = await ready(`${name}-target`);
    await seedSamples(source);
    const [user] = await source.db
      .insert(adminUsers)
      .values({ email: 'a@example.com', name: 'x', passwordHash: 'x', roleId: 'role-owner' })
      .returning();
    await source.db.insert(mediaAssets).values({
      id: 'media-1',
      objectKey: 'services/a.webp',
      visibility: 'public',
      originalFilename: 'a.png',
      mimeType: 'image/webp',
      sizeBytes: 1,
      sha256: 'a',
      uploadedBy: user?.id ?? null,
    });
    await source.db.update(services).set({ nameEn: 'New name', mediaId: 'media-1' }).where(spare);
    return { source, target };
  }

  it('only reports unless told to write', async () => {
    const { source, target } = await pair('report');
    const report = await transferContent(source, target);
    expect(report.find((line) => line.table === 'media_assets')).toMatchObject({ added: 1 });
    expect(await target.db.select().from(mediaAssets)).toEqual([]);
  });

  it('copies content, and leaves users and customers behind', async () => {
    const { source, target } = await pair('copy');
    await transferContent(source, target, { apply: true });
    expect((await target.db.select().from(services).where(spare))[0]).toMatchObject({
      nameEn: 'New name',
      mediaId: 'media-1',
    });
    expect((await target.db.select().from(mediaAssets))[0]?.uploadedBy).toBeNull();
    expect(await target.db.select().from(adminUsers)).toEqual([]);
    expect(await target.db.select().from(inquiries)).toEqual([]);

    const again = await transferContent(source, target);
    expect(again.every((line) => line.added === 0 && line.changed === 0)).toBe(true);
  });

  it('does not overwrite newer work in the target by accident', async () => {
    const { source, target } = await pair('newer');
    const later = new Date(Date.now() + 60_000);
    await target.db
      .update(services)
      .set({ nameEn: 'Production edit', updatedAt: later })
      .where(spare);
    await expect(transferContent(source, target, { apply: true })).rejects.toThrow(
      'service-spare-parts',
    );
    expect((await target.db.select().from(services).where(spare))[0]?.nameEn).toBe(
      'Production edit',
    );
    expect(await target.db.select().from(mediaAssets)).toEqual([]);

    await transferContent(source, target, { apply: true, overwriteNewer: true });
    expect((await target.db.select().from(services).where(spare))[0]?.nameEn).toBe('New name');
  });

  it('protects newer texts too', async () => {
    const { source, target } = await pair('texts');
    const later = new Date(Date.now() + 60_000);
    const link = eq(socialLinks.platform, 'linkedin');
    await source.db.update(socialLinks).set({ url: 'https://example.com/source' }).where(link);
    await target.db
      .update(socialLinks)
      .set({ url: 'https://example.com/target', updatedAt: later })
      .where(link);
    await expect(transferContent(source, target, { apply: true })).rejects.toThrow('linkedin');
  });

  it('moves uses of pictures only together with what uses them', async () => {
    const { source, target } = await pair('uses');
    const use = { mediaId: 'media-1', field: 'image' };
    await source.db.insert(mediaUsages).values([
      { ...use, entityType: 'services', entityId: 'service-spare-parts' },
      { ...use, entityType: 'employees', entityId: 'sample-employee' },
    ]);
    await transferContent(source, target, { apply: true });
    const moved = await target.db.select().from(mediaUsages);
    expect(moved.map((row) => row.entityType)).toEqual(['services']);
  });

  it('tells similar keys apart', async () => {
    const { source, target } = await pair('keys');
    const text = { language: 'en', value: 'x' } as const;
    for (const { db } of [source, target]) {
      await db.insert(contentSections).values([
        { id: 'a', page: 'home', key: 'a', position: 1 },
        { id: 'a/b', page: 'home', key: 'b', position: 2 },
      ]);
    }
    await source.db.insert(contentTranslations).values({ ...text, sectionId: 'a/b', field: 'c' });
    await target.db.insert(contentTranslations).values({ ...text, sectionId: 'a', field: 'b/c' });
    await transferContent(source, target, { apply: true });
    const moved = await target.db.select().from(contentTranslations);
    expect(moved.filter(({ sectionId }) => sectionId.startsWith('a'))).toHaveLength(2);
  });

  it('writes nothing when one row fails', async () => {
    const { source, target } = await pair('fail');
    await source.db.insert(equipmentBrands).values({ id: 'brand-new', name: 'Same name' });
    await target.db.insert(equipmentBrands).values({ id: 'brand-other', name: 'Same name' });
    await expect(transferContent(source, target, { apply: true })).rejects.toThrow();
    expect(await target.db.select().from(mediaAssets)).toEqual([]);
  });

  it('refuses a target without the migrations', async () => {
    const source = await ready('old-source');
    const target = await connect({ url: file('old-target') });
    open.push(target);
    await expect(transferContent(source, target)).rejects.toThrow(
      'target database needs migrations',
    );
    expect(await source.db.select().from(roles)).toHaveLength(4);
  });
});

describe('backup and restore', () => {
  async function used(name: string): Promise<Connection> {
    const c = await ready(name);
    await seedSamples(c);
    await c.db.insert(adminUsers).values({
      id: 'u1',
      email: 'a@example.com',
      name: 'A',
      passwordHash: 'x',
      roleId: 'role-owner',
    });
    const now = new Date();
    await c.db
      .insert(sessions)
      .values({ idHash: 'h', userId: 'u1', lastSeenAt: now, expiresAt: now });
    await c.db.insert(auditLogs).values({ action: 'user.created', summary: 'A', actorId: 'u1' });
    // An issued quotation is locked, and a revision refers to it
    await c.db
      .update(quotations)
      .set({ status: 'issued', issuedSnapshot: { text: 'عرض سعر' } })
      .where(eq(quotations.id, 'sample-quotation'));
    await c.db.insert(quotations).values({
      id: 'a-revision',
      reference: 'SAMPLE-Q-1-R1',
      language: 'ar',
      customerCompany: 'مصنع',
      currency: 'EGP',
      taxBp: 0,
      subtotalMinor: 0,
      taxMinor: 0,
      totalMinor: 0,
      revisionOf: 'sample-quotation',
    });
    return c;
  }

  it('brings everything back into an empty database, with its locks', async () => {
    const source = await used('backup-source');
    const target = path.join(folder, 'backups');
    const { file: copy, lines } = await backupDatabase(source, target);
    expect(readdirSync(target)).toEqual([path.basename(copy)]);
    expect(lines.length).toBeGreaterThan(33);

    const saved = await connect({ url: pathToFileURL(copy).href });
    const restored = await connect({ url: file('restored') });
    open.push(saved, restored);
    await copyDatabase(saved, restored);

    expect(await pendingMigrations(restored)).toEqual([]);
    for (const table of [quotations, quotationItems, auditLogs, services, contentTranslations]) {
      expect(await restored.db.select().from(table)).toEqual(await source.db.select().from(table));
    }
    // Nobody stays signed in
    expect(await restored.db.select().from(sessions)).toEqual([]);
    await expect(
      restored.client.execute("update quotations set tax_bp = 1 where id = 'sample-quotation'"),
    ).rejects.toThrow('issued quotation is locked');
  });

  it('never writes into a database that is in use', async () => {
    const source = await used('backup-busy');
    const target = await ready('backup-not-empty');
    await expect(copyDatabase(source, target)).rejects.toThrow('not empty');
  });

  it('leaves no half copy behind, and keeps only the newest ones', async () => {
    const target = path.join(folder, 'kept');
    const empty = await connect({ url: file('backup-empty') });
    open.push(empty);
    await expect(backupDatabase(empty, target)).rejects.toThrow('source database is empty');
    expect(readdirSync(target)).toEqual([]);

    const source = await ready('backup-kept');
    for (const day of [1, 2, 3]) {
      await backupDatabase(source, target, { keep: 2, now: new Date(Date.UTC(2027, 0, day)) });
    }
    expect(readdirSync(target).sort()).toEqual([
      'prime-iis-2027-01-02T00-00-00Z.db',
      'prime-iis-2027-01-03T00-00-00Z.db',
    ]);
  });
});
