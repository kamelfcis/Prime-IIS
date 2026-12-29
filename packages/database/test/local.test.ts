import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import {
  connect,
  equipmentBrands,
  inquiries,
  mediaAssets,
  pendingMigrations,
  quotationItems,
  resolveDatabaseUrl,
  roles,
  runMigrations,
  seedBase,
  seedSamples,
  services,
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

  it('leaves a Turso address alone', () => {
    expect(resolveDatabaseUrl('libsql://x.turso.io')).toBe('libsql://x.turso.io');
  });
});

describe('new database', () => {
  it('knows that it needs migrations', async () => {
    const connection = await connect({ url: file('empty') });
    open.push(connection);
    expect(await pendingMigrations(connection)).toEqual(['0000_initial', '0001_locks']);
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
