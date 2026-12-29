import { and, eq, getTableColumns, getTableName } from 'drizzle-orm';
import { getTableConfig, type SQLiteColumn, type SQLiteTable } from 'drizzle-orm/sqlite-core';
import type { Connection, Database } from './client';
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
/** Keeps one statement below the database's limit on values. */
const ROWS_PER_INSERT = 40;

type Row = Record<string, unknown>;
type Reader = Pick<Database, 'select'>;
export type TransferLine = {
  table: string;
  added: number;
  changed: number;
  same: number;
  /** Rows that someone edited in the target after the source was edited. */
  newerInTarget: string[];
};
type Plan = { line: TransferLine; table: SQLiteTable; inserts: Row[]; updates: Row[] };

function primaryKeys(table: SQLiteTable): [property: string, column: SQLiteColumn][] {
  const composite = getTableConfig(table).primaryKeys[0]?.columns ?? [];
  return Object.entries(getTableColumns(table)).filter(
    ([, column]) => column.primary || composite.some((other) => other.name === column.name),
  );
}

/** A row without the parts that may differ between two equal rows. */
const contentOf = (row: Row) =>
  JSON.stringify({ ...row, uploadedBy: null, createdAt: null, updatedAt: null });

async function readSource(reader: Reader): Promise<Map<SQLiteTable, Row[]>> {
  const source = new Map<SQLiteTable, Row[]>();
  const owners = new Set<string>();
  for (const table of TABLES) {
    let rows = (await reader.select().from(table)) as Row[];
    if (table === s.mediaUsages) {
      // Uses by employees or quotations stay behind, like their owners
      rows = rows.filter((row) => owners.has(`${row.entityType} ${row.entityId}`));
    }
    const [first] = primaryKeys(table);
    for (const row of rows) owners.add(`${getTableName(table)} ${row[first?.[0] ?? 'id']}`);
    // Accounts do not move, so the uploader is unknown in the target
    source.set(
      table,
      rows.map((row) => ('uploadedBy' in row ? { ...row, uploadedBy: null } : row)),
    );
  }
  return source;
}

async function compare(source: Map<SQLiteTable, Row[]>, target: Reader): Promise<Plan[]> {
  const plans: Plan[] = [];
  for (const [table, rows] of source) {
    const keys = primaryKeys(table);
    const keyOf = (row: Row) => JSON.stringify(keys.map(([property]) => row[property]));
    const existing = new Map(
      ((await target.select().from(table)) as Row[]).map((row) => [keyOf(row), row]),
    );
    const plan: Plan = {
      table,
      inserts: [],
      updates: [],
      line: { table: getTableName(table), added: 0, changed: 0, same: 0, newerInTarget: [] },
    };
    for (const row of rows) {
      const current = existing.get(keyOf(row));
      if (!current) {
        plan.line.added += 1;
        plan.inserts.push(row);
      } else if (contentOf(current) === contentOf(row)) {
        plan.line.same += 1;
      } else {
        plan.line.changed += 1;
        plan.updates.push(row);
        if (Number(current.updatedAt) > Number(row.updatedAt)) {
          plan.line.newerInTarget.push(keys.map(([property]) => String(row[property])).join(' '));
        }
      }
    }
    plans.push(plan);
  }
  return plans;
}

/**
 * Copies approved content from one database to another. It adds and updates, and never deletes.
 * Without apply it only reports. With apply, comparing and writing happen in one transaction,
 * so nobody can edit the target in between.
 */
export async function transferContent(
  source: Connection,
  target: Connection,
  { apply = false, overwriteNewer = false } = {},
): Promise<TransferLine[]> {
  for (const [name, connection] of Object.entries({ source, target })) {
    const pending = await pendingMigrations(connection);
    if (pending.length) {
      throw new Error(`The ${name} database needs migrations: ${pending.join(', ')}`);
    }
  }
  const rows = await readSource(source.db);
  if (!apply) return (await compare(rows, target.db)).map((plan) => plan.line);

  return target.db.transaction(async (tx) => {
    const plans = await compare(rows, tx);
    const newer = plans.flatMap(({ line }) =>
      line.newerInTarget.map((key) => `${line.table} ${key}`),
    );
    if (newer.length && !overwriteNewer) {
      throw new Error(`Newer in the target, so nothing was written: ${newer.join(', ')}`);
    }
    for (const { table, inserts, updates } of plans) {
      for (let at = 0; at < inserts.length; at += ROWS_PER_INSERT) {
        await tx.insert(table).values(inserts.slice(at, at + ROWS_PER_INSERT));
      }
      const keys = primaryKeys(table);
      for (const row of updates) {
        await tx
          .update(table)
          .set(row)
          .where(and(...keys.map(([property, column]) => eq(column, row[property]))));
      }
    }
    return plans.map((plan) => plan.line);
  });
}
