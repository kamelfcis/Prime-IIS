import * as database from '@prime/database';
import type { MediaUse } from '@prime/shared';
import { getTableColumns, getTableName, is, sql, type SQL } from 'drizzle-orm';
import { getTableConfig, SQLiteTable, type SQLiteColumn } from 'drizzle-orm/sqlite-core';

/** Every column of the schema that points to a picture. A new one is found by itself. */
const REFERENCES = (Object.values(database) as unknown[])
  .filter((value): value is SQLiteTable => is(value, SQLiteTable))
  .flatMap((table) =>
    getTableConfig(table)
      .foreignKeys.map((key) => key.reference())
      .filter(({ foreignTable }) => foreignTable === database.mediaAssets)
      .map(({ columns }) => ({ table, column: columns[0] as SQLiteColumn })),
  );

type Reader = Pick<database.Database, 'all'>;

/** Where a picture is used. Rows in the bin do not count. */
export async function findUses(db: Reader, mediaId: string): Promise<MediaUse[]> {
  const parts = REFERENCES.map(({ table, column }): SQL => {
    const columns: Record<string, SQLiteColumn> = getTableColumns(table);
    if (table === database.mediaUsages) {
      return sql`select ${columns.entityType} as "table", ${columns.entityId} as "id", null as "nameAr", null as "nameEn" from ${table} where ${column} = ${mediaId}`;
    }
    const name = columns.name ?? columns.reference;
    const [id, nameAr, nameEn] = [
      columns.id ?? columns.templateId,
      columns.nameAr ?? name,
      columns.nameEn ?? name,
    ].map((item) => (item ? sql`${item}` : sql`null`));
    const inUse = columns.deletedAt ? sql` and ${columns.deletedAt} is null` : sql``;
    return sql`select ${sql.raw(`'${getTableName(table)}'`)} as "table", cast(${id} as text) as "id", ${nameAr} as "nameAr", ${nameEn} as "nameEn" from ${table} where ${column} = ${mediaId}${inUse}`;
  });
  const rows = await db.all<MediaUse>(sql.join(parts, sql` union all `));
  // Visitors can still see it, although nothing in the dashboard uses it any more
  if (!rows.length) {
    rows.push(
      ...(await db.all<MediaUse>(sql`
        select 'published_snapshots' as "table", '' as "id",
          'الموقع المنشور. انشر التغييرات الأول' as "nameAr",
          'The published website. Publish the changes first' as "nameEn"
        from website_settings
        join published_snapshots on revision = published_revision
        where instr(content, ${`/${mediaId}/`}) > 0`)),
    );
  }
  return rows.map(({ table, id, nameAr, nameEn }) => ({ table, id: id ?? '', nameAr, nameEn }));
}
