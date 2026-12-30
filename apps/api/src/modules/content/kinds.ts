import {
  equipmentBrands,
  productCategories,
  products,
  services,
  socialLinks,
  type Database,
} from '@prime/database';
import type { ItemInput, ItemKind, PublishStatus } from '@prime/shared';
import { and, eq, isNull, ne, sql } from 'drizzle-orm';
import type { SQLiteColumn, SQLiteTable } from 'drizzle-orm/sqlite-core';

export type Reader = Pick<Database, 'select'>;
type Values = Record<string, unknown>;
/** What sets one list apart from the others. Everything else is the same for all of them. */
export type Kind<K extends ItemKind = ItemKind> = {
  table: SQLiteTable;
  columns: {
    id: SQLiteColumn;
    position: SQLiteColumn;
    updatedAt: SQLiteColumn;
    /** Missing where rows are really removed. */
    deletedAt?: SQLiteColumn;
    /** Rows are in order within the same value. */
    group?: SQLiteColumn;
  };
  search: SQLiteColumn[];
  label: (row: Values) => string;
  toRow: (input: ItemInput<K>) => Values;
  toInput: (row: Values) => unknown;
  statusToRow: (status: PublishStatus) => Values;
  isPublished: (row: Values) => boolean;
  /** Values that only exist on creation. */
  onCreate?: (db: Reader, input: ItemInput<K>, id: string) => Promise<Values>;
  /** Problems that need the database, by field. */
  problems?: (
    db: Reader,
    input: ItemInput<K>,
    id: string | null,
  ) => Promise<Record<string, string>>;
  /** Names of other rows that need this one. */
  usedBy?: (db: Reader, id: string) => Promise<string[]>;
};

const withStatus = {
  statusToRow: (status: PublishStatus) => ({ status }),
  isPublished: (row: Values) => row.status === 'published',
};
const nameOf = (row: Values) => String(row.nameEn);

/** An address made of the English name. Free, or with a number behind it. */
async function freeSlug(
  db: Reader,
  table: typeof services | typeof productCategories | typeof products,
  name: string,
): Promise<string> {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'item';
  const rows = await db.select({ slug: table.slug }).from(table).where(isNull(table.deletedAt));
  const taken = new Set(rows.map(({ slug }) => slug));
  let slug = base;
  for (let number = 2; taken.has(slug); number += 1) slug = `${base}-${number}`;
  return slug;
}
const productsWith = (db: Reader, column: SQLiteColumn, id: string) =>
  db
    .select({ name: products.nameEn })
    .from(products)
    .where(and(eq(column, id), isNull(products.deletedAt)))
    .limit(5)
    .then((rows) => rows.map(({ name }) => name));

const service: Kind<'services'> = {
  table: services,
  columns: services,
  search: [services.nameAr, services.nameEn, services.descriptionAr, services.descriptionEn],
  label: nameOf,
  toRow: (input) => input,
  toInput: (row) => row,
  ...withStatus,
  onCreate: async (db, { nameEn }) => ({ slug: await freeSlug(db, services, nameEn) }),
};
const category: Kind<'categories'> = {
  table: productCategories,
  columns: productCategories,
  search: [
    productCategories.nameAr,
    productCategories.nameEn,
    productCategories.descriptionAr,
    productCategories.descriptionEn,
  ],
  label: nameOf,
  toRow: (input) => input,
  toInput: (row) => row,
  ...withStatus,
  onCreate: async (db, { nameEn }) => ({ slug: await freeSlug(db, productCategories, nameEn) }),
  usedBy: (db, id) => productsWith(db, products.categoryId, id),
};
const brand: Kind<'brands'> = {
  table: equipmentBrands,
  columns: equipmentBrands,
  search: [equipmentBrands.name, equipmentBrands.scopeAr, equipmentBrands.scopeEn],
  label: (row) => String(row.name),
  toRow: ({ mediaId, logoPermissionRef, ...input }) => ({
    ...input,
    logoMediaId: mediaId,
    logoPermissionRef: logoPermissionRef || null,
  }),
  toInput: ({ logoMediaId, logoPermissionRef, ...row }) => ({
    ...row,
    mediaId: logoMediaId,
    logoPermissionRef: logoPermissionRef ?? '',
  }),
  ...withStatus,
  async problems(db, { name }, id) {
    const [taken] = await db
      .select({ id: equipmentBrands.id })
      .from(equipmentBrands)
      .where(
        and(
          eq(sql`lower(${equipmentBrands.name})`, name.toLowerCase()),
          isNull(equipmentBrands.deletedAt),
          id ? ne(equipmentBrands.id, id) : undefined,
        ),
      );
    return taken ? { name: 'name_taken' } : {};
  },
  usedBy: (db, id) => productsWith(db, products.brandId, id),
};
const product: Kind<'products'> = {
  table: products,
  columns: { ...products, group: products.categoryId },
  search: [
    products.nameAr,
    products.nameEn,
    products.partNumber,
    products.descriptionAr,
    products.descriptionEn,
  ],
  label: nameOf,
  toRow: (input) => input,
  toInput: (row) => row,
  ...withStatus,
  onCreate: async (db, { nameEn }) => ({ slug: await freeSlug(db, products, nameEn) }),
  async problems(db, { categoryId, brandId }) {
    const problems: Record<string, string> = {};
    const [found] = await db
      .select({ id: productCategories.id })
      .from(productCategories)
      .where(and(eq(productCategories.id, categoryId), isNull(productCategories.deletedAt)));
    if (!found) problems.categoryId = 'missing';
    if (brandId) {
      const [known] = await db
        .select({ id: equipmentBrands.id })
        .from(equipmentBrands)
        .where(and(eq(equipmentBrands.id, brandId), isNull(equipmentBrands.deletedAt)));
      if (!known) problems.brandId = 'missing';
    }
    return problems;
  },
};
const link: Kind<'social'> = {
  table: socialLinks,
  columns: {
    id: socialLinks.id,
    position: socialLinks.position,
    updatedAt: socialLinks.updatedAt,
  },
  search: [socialLinks.label, socialLinks.url],
  label: (row) => String(row.label),
  toRow: (input) => input,
  toInput: (row) => row,
  statusToRow: (status) => ({ isVisible: status === 'published' }),
  isPublished: (row) => row.isVisible === true,
  // Only tells rows apart. The label is what people read
  onCreate: async (_db, _input, id) => ({ platform: id }),
};

export const KINDS: { [K in ItemKind]: Kind<K> } = {
  services: service,
  categories: category,
  brands: brand,
  products: product,
  social: link,
};
