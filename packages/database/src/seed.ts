import { PERMISSION_KEYS, PERMISSIONS, ROLE_KEYS, ROLES } from '@prime/shared';
import { and, eq, sql } from 'drizzle-orm';
import type { Connection } from './client';
import * as s from './schema/index';
import {
  BRANDS,
  CATEGORIES,
  COMPANY,
  SECTIONS,
  SEO,
  SERVICES,
  SOCIAL_LINKS,
  TEMPLATES,
  TRANSLATIONS,
} from './seed-content';

/**
 * Roles, settings and the approved catalogue. Safe to run again: it adds what is missing
 * and never changes content that someone has edited. Ids are fixed, so a local and a
 * production database agree on them.
 */
export async function seedBase({ db }: Connection): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .insert(s.permissions)
      .values(PERMISSION_KEYS.map((key) => ({ key, description: PERMISSIONS[key] })))
      .onConflictDoUpdate({
        target: s.permissions.key,
        set: { description: sql`excluded.description` },
      });
    await tx
      .insert(s.roles)
      .values(
        ROLE_KEYS.map((key) => ({
          id: `role-${key}`,
          key,
          nameEn: ROLES[key].nameEn,
          nameAr: ROLES[key].nameAr,
          isSystem: true,
        })),
      )
      .onConflictDoNothing();
    // Built-in roles always match the code
    await tx.delete(s.rolePermissions);
    await tx
      .insert(s.rolePermissions)
      .values(
        ROLE_KEYS.flatMap((key) =>
          ROLES[key].permissions.map((permissionKey) => ({ roleId: `role-${key}`, permissionKey })),
        ),
      );

    const isNew = await tx
      .insert(s.companySettings)
      .values(COMPANY)
      .onConflictDoNothing()
      .returning({ id: s.companySettings.id });
    // Only once: a link that someone deleted must not come back
    if (isNew.length) await tx.insert(s.socialLinks).values(SOCIAL_LINKS).onConflictDoNothing();
    await tx.insert(s.websiteTemplateConfigs).values(TEMPLATES).onConflictDoNothing();
    // Databases from before Phase 06 have the templates, but not their texts yet
    for (const { templateId, presentation, updatedAt } of TEMPLATES) {
      await tx
        .update(s.websiteTemplateConfigs)
        .set({ presentation, updatedAt })
        .where(
          and(
            eq(s.websiteTemplateConfigs.templateId, templateId),
            sql`${s.websiteTemplateConfigs.presentation} = '{}'`,
          ),
        );
    }
    await tx.insert(s.contentSections).values(SECTIONS).onConflictDoNothing();
    await tx.insert(s.contentTranslations).values(TRANSLATIONS).onConflictDoNothing();
    await tx.insert(s.seoSettings).values(SEO).onConflictDoNothing();
    await tx
      .insert(s.websiteSettings)
      .values({ id: 1, activeTemplateId: 'a' })
      .onConflictDoNothing();
    await tx.insert(s.services).values(SERVICES).onConflictDoNothing();
    await tx.insert(s.productCategories).values(CATEGORIES).onConflictDoNothing();
    await tx.insert(s.equipmentBrands).values(BRANDS).onConflictDoNothing();
  });
}

/** Invented customers and one employee, to try the dashboard. Only for a local file. */
export async function seedSamples({ db, isLocal }: Connection): Promise<void> {
  if (!isLocal) throw new Error('Sample data is only for a local database');
  await db.transaction(async (tx) => {
    await tx
      .insert(s.inquiries)
      .values([
        {
          id: 'sample-inquiry-1',
          reference: 'SAMPLE-1',
          need: 'drive_repair',
          company: 'مصنع تجريبي',
          contactName: 'عميل تجريبي',
          email: 'customer@example.com',
          message: 'مغير السرعة يعرض كود عطل عند بدء التشغيل.',
          language: 'ar',
          sourceTemplate: 'a',
        },
        {
          id: 'sample-inquiry-2',
          reference: 'SAMPLE-2',
          need: 'part',
          company: 'Sample factory',
          contactName: 'Sample customer',
          email: 'buyer@example.com',
          message: 'Please quote part SAMPLE-CB-01, quantity 4.',
          language: 'en',
          sourceTemplate: 'c',
          status: 'in_progress',
        },
      ])
      .onConflictDoNothing();
    await tx
      .insert(s.employees)
      .values({
        id: 'sample-employee',
        nameEn: 'Sample Employee',
        nameAr: 'موظف تجريبي',
        titleEn: 'Sales Engineer',
        titleAr: 'مهندس مبيعات',
        email: 'employee@example.com',
      })
      .onConflictDoNothing();
    await tx
      .insert(s.businessCards)
      .values({ id: 'sample-card', employeeId: 'sample-employee', slug: 'sample-employee' })
      .onConflictDoNothing();
    // Leave an existing one alone: it may have been issued since
    const existing = await tx.query.quotations.findFirst({
      where: eq(s.quotations.id, 'sample-quotation'),
    });
    if (!existing) {
      await tx.insert(s.quotations).values({
        id: 'sample-quotation',
        reference: 'SAMPLE-Q-1',
        inquiryId: 'sample-inquiry-2',
        language: 'en',
        customerCompany: 'Sample factory',
        currency: 'EGP',
        taxBp: 1400,
        subtotalMinor: 400_000,
        taxMinor: 56_000,
        totalMinor: 456_000,
      });
      await tx.insert(s.quotationItems).values({
        id: 'sample-item',
        quotationId: 'sample-quotation',
        position: 1,
        description: 'Motor protection breaker',
        partNumber: 'SAMPLE-CB-01',
        quantityMilli: 4000,
        unitPriceMinor: 100_000,
        lineTotalMinor: 400_000,
      });
    }
  });
}
