import { and, eq, getTableColumns, getTableName, type SQL } from 'drizzle-orm';
import { getTableConfig, type SQLiteColumn, type SQLiteTable } from 'drizzle-orm/sqlite-core';
import type { Connection } from './client';
import { pendingMigrations } from './migrate';
import * as s from './schema/index';

/**
 * Content and pictures only, parents before children. Users, sessions, customers,
 * quotations, employees and logs never move between databases.
 */
const TABLES: SQLiteTable[] = [
  s.mediaAssets,
  s.companySettings,
  s.socialLinks,
  s.websiteTemplateConfigs,
  s.contentSections,
  s.contentTranslations,
  s.seoSettings,
  s.services,
  s.productCategories,
  s.equipmentBrands,
  s.products,
  s.mediaUsages,
];

type Row = Record<string, unknown>;
export type TransferLine = {
  table: string;
  added: number;
  changed: number;
  same: number;
  /** Rows that someone edited in the target after the source was edited. */
  newerInTarget: string[];
};

function primaryKeys(table: SQLiteTable): [property: string, column: SQLiteColumn][] {
  const composite = getTableConfig(table).primaryKeys[0]?.columns ?? [];
  return Object.entries(getTableColumns(table)).filter(
    ([, column]) => column.primary || composite.some((other) => other.name === column.name),
  );
}

/** A row without the parts that may differ between two equal rows. */
const contentOf = (row: Row) =>
  JSON.stringify({ ...row, uploadedBy: null, createdAt: null, updatedAt: null });

/**
 * Copies approved content from one database to another. It adds and updates, and never deletes.
 * Without apply it only reports. All changes happen in one transaction.
 */
export async function transferContent(
  source: Connection,
  target: Connection,
  { apply = false, overwriteNewer = false } = {},
): Promise<TransferLine[]> {
  for (const [name, connection] of Object.entries({ source, target })) {
    const pending = await pendingMigrations(connection);
    if (pending.length)
      throw new Error(`The ${name} database needs migrations: ${pending.join(', ')}`);
  }

  const report: TransferLine[] = [];
  const writes: { table: SQLiteTable; row: Row; where?: SQL | undefined }[] = [];

  for (const table of TABLES) {
    const keys = primaryKeys(table);
    const keyOf = (row: Row) => keys.map(([property]) => String(row[property])).join('/');
    const existing = new Map(
      ((await target.db.select().from(table)) as Row[]).map((row) => [keyOf(row), row]),
    );
    const line: TransferLine = {
      table: getTableName(table),
      added: 0,
      changed: 0,
      same: 0,
      newerInTarget: [],
    };
    for (const original of (await source.db.select().from(table)) as Row[]) {
      // Accounts do not move, so the uploader is unknown in the target
      const row = 'uploadedBy' in original ? { ...original, uploadedBy: null } : original;
      const current = existing.get(keyOf(row));
      if (!current) {
        line.added += 1;
        writes.push({ table, row });
        continue;
      }
      if (contentOf(current) === contentOf(row)) {
        line.same += 1;
        continue;
      }
      line.changed += 1;
      if (Number(current.updatedAt ?? 0) > Number(row.updatedAt ?? 0)) {
        line.newerInTarget.push(keyOf(row));
      }
      writes.push({
        table,
        row,
        where: and(...keys.map(([property, column]) => eq(column, row[property]))),
      });
    }
    report.push(line);
  }

  if (!apply) return report;
  const newer = report.flatMap((line) => line.newerInTarget.map((key) => `${line.table} ${key}`));
  if (newer.length && !overwriteNewer) {
    throw new Error(`Newer in the target, so nothing was written: ${newer.join(', ')}`);
  }
  await target.db.transaction(async (tx) => {
    for (const { table, row, where } of writes) {
      if (where) await tx.update(table).set(row).where(where);
      else await tx.insert(table).values(row);
    }
  });
  return report;
}
