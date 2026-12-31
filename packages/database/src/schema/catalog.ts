import { PUBLISH_STATUSES, SERVICE_AVAILABILITIES } from '@prime/shared';
import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { createdAt, deletedAt, id, isJson, json, notDeleted, oneOf, updatedAt } from './columns';
import { mediaRef } from './media';

const names = () => ({
  nameEn: text('name_en').notNull(),
  nameAr: text('name_ar').notNull(),
  descriptionEn: text('description_en').notNull().default(''),
  descriptionAr: text('description_ar').notNull().default(''),
});
const listing = () => ({
  position: integer('position').notNull().default(0),
  status: text('status', { enum: PUBLISH_STATUSES }).notNull().default('draft'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: deletedAt(),
});

export const services = sqliteTable(
  'services',
  {
    id: id(),
    slug: text('slug').notNull(),
    ...names(),
    availability: text('availability', { enum: SERVICE_AVAILABILITIES }).notNull(),
    mediaId: mediaRef('media_id'),
    ...listing(),
  },
  (t) => [
    // A deleted service must not keep its address from a new one
    uniqueIndex('ux_services_slug').on(t.slug).where(notDeleted(t.deletedAt)),
    index('ix_services_list').on(t.status, t.position).where(notDeleted(t.deletedAt)),
    oneOf('ck_services_availability', t.availability, SERVICE_AVAILABILITIES),
    oneOf('ck_services_status', t.status, PUBLISH_STATUSES),
  ],
);

export const productCategories = sqliteTable(
  'product_categories',
  {
    id: id(),
    slug: text('slug').notNull(),
    ...names(),
    /** What a customer should send for a price. */
    quoteNeedsEn: json<string[]>('quote_needs_en').notNull().default([]),
    quoteNeedsAr: json<string[]>('quote_needs_ar').notNull().default([]),
    mediaId: mediaRef('media_id'),
    ...listing(),
  },
  (t) => [
    uniqueIndex('ux_categories_slug').on(t.slug).where(notDeleted(t.deletedAt)),
    isJson('ck_categories_needs_en', t.quoteNeedsEn),
    isJson('ck_categories_needs_ar', t.quoteNeedsAr),
    oneOf('ck_categories_status', t.status, PUBLISH_STATUSES),
  ],
);

export const equipmentBrands = sqliteTable(
  'equipment_brands',
  {
    id: id(),
    name: text('name').notNull(),
    scopeEn: text('scope_en').notNull().default(''),
    scopeAr: text('scope_ar').notNull().default(''),
    logoMediaId: mediaRef('logo_media_id'),
    /** Where the logo comes from and what the brand owner allows. A logo needs it. */
    logoPermissionRef: text('logo_permission_ref'),
    /** The dashboard can keep a logo and still show the name. */
    logoShown: integer('logo_shown', { mode: 'boolean' }).notNull().default(true),
    ...listing(),
  },
  (t) => [
    uniqueIndex('ux_brands_name').on(t.name).where(notDeleted(t.deletedAt)),
    oneOf('ck_brands_status', t.status, PUBLISH_STATUSES),
    check('ck_brands_logo', sql`${t.logoMediaId} is null or ${t.logoPermissionRef} is not null`),
  ],
);

export type Specification = { nameEn: string; nameAr: string; value: string };
export const products = sqliteTable(
  'products',
  {
    id: id(),
    slug: text('slug').notNull(),
    categoryId: text('category_id')
      .notNull()
      .references(() => productCategories.id, { onDelete: 'restrict' }),
    brandId: text('brand_id').references(() => equipmentBrands.id, { onDelete: 'restrict' }),
    partNumber: text('part_number'),
    ...names(),
    specifications: json<Specification[]>('specifications').notNull().default([]),
    mediaId: mediaRef('media_id'),
    ...listing(),
  },
  (t) => [
    uniqueIndex('ux_products_slug').on(t.slug).where(notDeleted(t.deletedAt)),
    index('ix_products_category').on(t.categoryId, t.position),
    index('ix_products_brand').on(t.brandId),
    index('ix_products_part').on(t.partNumber),
    isJson('ck_products_specifications', t.specifications),
    oneOf('ck_products_status', t.status, PUBLISH_STATUSES),
  ],
);
