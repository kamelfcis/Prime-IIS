import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  adminUsers,
  auditLogs,
  connect,
  equipmentBrands,
  mediaAssets,
  mediaUsages,
  pendingMigrations,
  products,
  profileRequests,
  quotationItems,
  quotations,
  rolePermissions,
  roles,
  runMigrations,
  seedBase,
  services,
  sessions,
  websiteSettings,
  type Connection,
} from '../src/index';

/** Drizzle wraps the database's own message. This finds it. */
async function refusal(work: PromiseLike<unknown>): Promise<string> {
  try {
    await work;
  } catch (error) {
    const messages: string[] = [];
    for (let at: unknown = error; at instanceof Error; at = at.cause) messages.push(at.message);
    return messages.join(' | ');
  }
  return 'accepted';
}

/** The same checks for a local file and for Turso. The database must start empty. */
export function databaseRules(name: string, settings: () => { url: string; authToken?: string }) {
  describe(name, () => {
    let c: Connection;
    let userId = '';
    let mediaId = '';

    beforeAll(async () => {
      c = await connect(settings());
      await runMigrations(c);
      await seedBase(c);
      const [user] = await c.db
        .insert(adminUsers)
        .values({
          email: 'owner@example.com',
          name: 'Owner',
          passwordHash: 'x',
          roleId: 'role-owner',
        })
        .returning();
      userId = user?.id ?? '';
      const [media] = await c.db
        .insert(mediaAssets)
        .values({
          objectKey: 'services/test.webp',
          visibility: 'public',
          originalFilename: 'test.png',
          mimeType: 'image/webp',
          sizeBytes: 10,
          sha256: 'abc',
          uploadedBy: userId,
        })
        .returning();
      mediaId = media?.id ?? '';
    }, 120_000);
    afterAll(() => c?.close());

    it('has every migration, and running them again changes nothing', async () => {
      expect(await pendingMigrations(c)).toEqual([]);
      await runMigrations(c);
      expect(await pendingMigrations(c)).toEqual([]);
    });

    it('has 34 tables and 14 triggers', async () => {
      const { rows } = await c.client.execute(
        "select type, count(*) from sqlite_master where name not like 'sqlite_%' and name not like '\\_%' escape '\\' and name not like 'libsql%' and type in ('table', 'trigger') group by type order by type",
      );
      expect(rows.map((row) => [row[0], Number(row[1])])).toEqual([
        ['table', 34],
        ['trigger', 14],
      ]);
    });

    it('creates, reads, changes and deletes', async () => {
      const { db } = c;
      const values = {
        slug: 'crud',
        nameEn: 'Test',
        nameAr: 'تجربة عربية',
        availability: 'core',
      } as const;
      const [created] = await db.insert(services).values(values).returning();
      const id = created?.id ?? '';
      expect(created).toMatchObject({ ...values, status: 'draft', deletedAt: null });
      expect(created?.createdAt).toBeInstanceOf(Date);

      await db.update(services).set({ status: 'published' }).where(eq(services.id, id));
      expect(await db.query.services.findFirst({ where: eq(services.id, id) })).toMatchObject({
        status: 'published',
        nameAr: 'تجربة عربية',
      });
      await db.delete(services).where(eq(services.id, id));
      expect(await db.query.services.findFirst({ where: eq(services.id, id) })).toBeUndefined();
    });

    it('keeps data after the connection closes', async () => {
      await c.db.update(websiteSettings).set({ activeTemplateId: 'c' });
      const again = await connect(settings());
      try {
        expect((await again.db.select().from(websiteSettings))[0]?.activeTemplateId).toBe('c');
        await again.db.update(websiteSettings).set({ activeTemplateId: 'a' });
      } finally {
        again.close();
      }
    });

    it('undoes a whole transaction when one step fails', async () => {
      await expect(
        c.db.transaction(async (tx) => {
          await tx
            .insert(services)
            .values({ slug: 'half', nameEn: 'x', nameAr: 'x', availability: 'core' });
          throw new Error('stop');
        }),
      ).rejects.toThrow('stop');
      expect(await c.db.select().from(services).where(eq(services.slug, 'half'))).toEqual([]);
    });

    it('refuses broken references, also after a transaction', async () => {
      const broken = () =>
        c.db
          .insert(products)
          .values({ slug: 'p', categoryId: 'missing', nameEn: 'x', nameAr: 'x' });
      expect(await refusal(broken())).toMatch(/FOREIGN KEY/i);
      await c.db.transaction(async (tx) => {
        await tx.select().from(roles);
      });
      expect(await refusal(broken())).toMatch(/FOREIGN KEY/i);
      expect(
        await refusal(
          c.db.transaction((tx) =>
            tx
              .insert(products)
              .values({ slug: 'p', categoryId: 'missing', nameEn: 'x', nameAr: 'x' }),
          ),
        ),
      ).toMatch(/FOREIGN KEY/i);
    });

    it('refuses to delete a role or picture in use', async () => {
      await c.db
        .insert(mediaUsages)
        .values({ mediaId, entityType: 'services', entityId: 'x', field: 'image' });
      expect(await refusal(c.db.delete(mediaAssets))).toMatch(/FOREIGN KEY/i);
      expect(await refusal(c.db.delete(roles).where(eq(roles.id, 'role-owner')))).toMatch(
        /FOREIGN KEY/i,
      );
    });

    it('refuses the same email in other letter case', async () => {
      const work = c.db
        .insert(adminUsers)
        .values({ email: 'OWNER@example.com', name: 'x', passwordHash: 'x', roleId: 'role-owner' });
      expect(await refusal(work)).toMatch(/UNIQUE/i);
    });

    it('refuses values outside the lists', async () => {
      const run = (sql: string) => refusal(c.client.execute(sql));
      expect(await run("update website_settings set active_template_id = 'd'")).toMatch(
        /FOREIGN KEY/i,
      );
      expect(await run("update services set status = 'live'")).toMatch(/CHECK/i);
      expect(await run('update company_settings set quote_tax_bp = 10001')).toMatch(/CHECK/i);
      expect(await run("update website_template_configs set presentation = '{'")).toMatch(/CHECK/i);
      expect(
        await run(
          "insert into company_settings (id, name, full_name_en, updated_at) values (2, 'x', 'x', 1)",
        ),
      ).toMatch(/CHECK/i);
    });

    it('refuses a brand logo without permission, and an approval without a document', async () => {
      expect(await refusal(c.db.update(equipmentBrands).set({ logoMediaId: mediaId }))).toMatch(
        /CHECK/i,
      );
      expect(
        await refusal(
          c.db
            .insert(profileRequests)
            .values({ email: 'a@example.com', language: 'ar', status: 'approved' }),
        ),
      ).toMatch(/CHECK/i);
    });

    it('frees the address of a deleted service', async () => {
      const values = { slug: 'again', nameEn: 'x', nameAr: 'x', availability: 'core' } as const;
      await c.db.insert(services).values(values);
      expect(await refusal(c.db.insert(services).values(values))).toMatch(/UNIQUE/i);
      await c.db.update(services).set({ deletedAt: new Date() }).where(eq(services.slug, 'again'));
      expect(await refusal(c.db.insert(services).values(values))).toBe('accepted');
    });

    it('locks an issued quotation', async () => {
      const { db } = c;
      const [draft] = await db
        .insert(quotations)
        .values({ reference: 'T-1', language: 'ar', customerCompany: 'x', currency: 'EGP' })
        .returning();
      const id = draft?.id ?? '';
      const one = eq(quotations.id, id);
      const item = {
        quotationId: id,
        position: 1,
        description: 'x',
        quantityMilli: 2000,
        unitPriceMinor: 100_000,
        lineTotalMinor: 200_000,
      };
      await db.insert(quotationItems).values(item);
      const totals = { subtotalMinor: 200_000, taxMinor: 28_000, totalMinor: 228_000 };
      expect(
        await refusal(
          db
            .update(quotations)
            .set({ ...totals, totalMinor: 1 })
            .where(one),
        ),
      ).toMatch(/CHECK/i);
      expect(await refusal(db.update(quotations).set({ status: 'issued' }).where(one))).toMatch(
        /CHECK/i,
      );
      await db
        .update(quotations)
        .set({ ...totals, status: 'issued', issuedSnapshot: { total: 228_000 } })
        .where(one);

      const locked = /issued quotation is locked/;
      expect(await refusal(db.update(quotations).set({ customerCompany: 'y' }).where(one))).toMatch(
        locked,
      );
      expect(await refusal(db.update(quotations).set({ status: 'draft' }).where(one))).toMatch(
        locked,
      );
      expect(await refusal(db.delete(quotations).where(one))).toMatch(locked);
      const items = eq(quotationItems.quotationId, id);
      expect(
        await refusal(db.update(quotationItems).set({ unitPriceMinor: 1 }).where(items)),
      ).toMatch(locked);
      expect(await refusal(db.delete(quotationItems).where(items))).toMatch(locked);
      expect(await refusal(db.insert(quotationItems).values({ ...item, position: 2 }))).toMatch(
        locked,
      );
      expect(await refusal(db.update(quotations).set({ status: 'sent' }).where(one))).toBe(
        'accepted',
      );

      // "Replace" deletes the old row without asking the delete triggers
      const replace = (into: string, values: string) =>
        refusal(c.client.execute(`insert or replace into ${into} values (${values})`));
      const quote =
        'quotations (id, reference, language, customer_company, currency, created_at, updated_at)';
      expect(await replace(quote, `'${id}', 'T-9', 'ar', 'y', 'EGP', 1, 1`)).toMatch(locked);
      expect(await replace(quote, `'other', 'T-1', 'ar', 'y', 'EGP', 1, 1`)).toMatch(locked);
      const [other] = await db
        .insert(quotations)
        .values({ reference: 'T-2', language: 'ar', customerCompany: 'x', currency: 'EGP' })
        .returning();
      const [kept] = await db.select().from(quotationItems).where(items);
      const line =
        'quotation_items (id, quotation_id, position, description, quantity_milli, unit_price_minor, line_total_minor)';
      expect(await replace(line, `'${kept?.id}', '${other?.id}', 1, 'y', 1, 1, 1`)).toMatch(locked);
      expect(await db.select().from(quotationItems).where(items)).toHaveLength(1);

      // The PDF is made after issuing, and attached once
      const pdf = (pdfMediaId: string | null) =>
        refusal(db.update(quotations).set({ pdfMediaId }).where(one));
      expect(await pdf(mediaId)).toBe('accepted');
      expect(await pdf(null)).toMatch(locked);
    });

    it('keeps the audit log when the user is deleted, and never rewrites it', async () => {
      const { db } = c;
      const [user] = await db
        .insert(adminUsers)
        .values({ email: 'gone@example.com', name: 'x', passwordHash: 'x', roleId: 'role-sales' })
        .returning();
      const id = user?.id ?? '';
      await db
        .insert(sessions)
        .values({ idHash: 'h', userId: id, lastSeenAt: new Date(), expiresAt: new Date() });
      await db.insert(auditLogs).values({ actorId: id, action: 'login', summary: 'x' });
      // While the user exists, nobody can hide or change who did it
      expect(await refusal(db.update(auditLogs).set({ actorId: null }))).toMatch(/append-only/);
      expect(await refusal(db.update(auditLogs).set({ actorId: userId }))).toMatch(/append-only/);
      const [entry] = await db.select().from(auditLogs);
      expect(
        await refusal(
          c.client.execute(
            `insert or replace into audit_logs (id, action, summary, created_at) values ('${entry?.id}', 'x', 'x', 1)`,
          ),
        ),
      ).toMatch(/append-only/);
      await db.delete(adminUsers).where(eq(adminUsers.id, id));
      expect(await db.select().from(sessions)).toEqual([]);
      expect((await db.select().from(auditLogs))[0]).toMatchObject({
        actorId: null,
        action: 'login',
      });
      expect(await refusal(db.update(auditLogs).set({ summary: 'y' }))).toMatch(/append-only/);
      expect(await refusal(db.delete(auditLogs))).toMatch(/append-only/);
    });

    it('seeds again without touching edited content', async () => {
      const spare = eq(services.id, 'service-spare-parts');
      await c.db.update(services).set({ nameEn: 'Edited' }).where(spare);
      await seedBase(c);
      expect((await c.db.select().from(services).where(spare))[0]?.nameEn).toBe('Edited');
      expect(
        await c.db.select().from(rolePermissions).where(eq(rolePermissions.roleId, 'role-sales')),
      ).toHaveLength(2);
    });
  });
}
