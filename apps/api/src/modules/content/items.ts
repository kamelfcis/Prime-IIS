import type { Database } from '@prime/database';
import {
  changeStatusSchema,
  ITEM_KINDS,
  ITEM_PAGE_SIZE,
  ITEM_PERMISSIONS,
  itemInputSchemas,
  itemQuerySchema,
  moveItemSchema,
  seenAtSchema,
  type ItemInput,
  type ItemKind,
  type StoredItem,
} from '@prime/shared';
import { and, asc, count, eq, isNull, like, max, or, sql, type SQL } from 'drizzle-orm';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';
import { ulid } from 'ulid';
import { z } from 'zod';
import { HttpError } from '../../http/errors';
import { route, type Route } from '../../http/routes';
import { auditEntry } from '../audit/write';
import type { ModuleContext } from '../index';
import { changedFields, nextVersion, requireSeen } from './changes';
import { KINDS, type Kind, type Reader } from './kinds';
import { readPictures, requirePictures } from './pictures';

type Row = Record<string, unknown> & { id: string; updatedAt: Date };
const seen = z.object({ seenAt: seenAtSchema });

/** The same routes for every list: read, add, change, show or hide, move and delete. */
export const itemRoutes = (context: ModuleContext): Route[] =>
  ITEM_KINDS.flatMap((name) => routesOf(name, context));

function routesOf<K extends ItemKind>(name: K, { db, library, originOf }: ModuleContext): Route[] {
  const kind: Kind<K> = KINDS[name];
  const { table, columns } = kind;
  const inputSchema = itemInputSchemas[name];
  const access = ITEM_PERMISSIONS[name];
  const base = `/content/${name}`;
  const parse = (body: unknown) => inputSchema.parse(body) as ItemInput<K>;
  const exists = columns.deletedAt ? isNull(columns.deletedAt) : undefined;
  const inOrder = [
    ...(columns.group ? [asc(columns.group)] : []),
    asc(columns.position),
    asc(columns.id),
  ];

  // The tables differ, so their rows are read by column name
  const select = (tx: Reader, where: SQL | undefined) =>
    tx
      .select()
      .from(table)
      .where(and(exists, where))
      .orderBy(...inOrder);
  async function getRow(tx: Reader, id: unknown): Promise<Row> {
    const [row] = (await select(tx, eq(columns.id, String(id)))) as Row[];
    if (!row) throw new HttpError('not_found', 'This entry does not exist');
    return row;
  }
  async function present(tx: Reader, rows: Row[]): Promise<StoredItem<K>[]> {
    const inputs = rows.map((row) => parse(kind.toInput(row)));
    const pictureId = (input: ItemInput<K>) => ('mediaId' in input ? input.mediaId : null);
    const picture = await readPictures(tx, library, inputs.map(pictureId));
    return rows.map((row, index) => {
      const values = inputs[index] as ItemInput<K>;
      return {
        id: row.id,
        status: kind.isPublished(row) ? 'published' : 'draft',
        updatedAt: row.updatedAt.toISOString(),
        picture: picture(pictureId(values)),
        values,
      };
    });
  }
  async function presentOne(tx: Reader, id: string): Promise<StoredItem<K>> {
    const [item] = await present(tx, [await getRow(tx, id)]);
    return item as StoredItem<K>;
  }
  async function check(tx: Reader, input: ItemInput<K>, id: string | null) {
    const problems = (await kind.problems?.(tx, input, id)) ?? {};
    if (Object.keys(problems).length) {
      throw new HttpError('validation_failed', 'Some fields are not valid', problems);
    }
    if ('mediaId' in input) await requirePictures(tx, { mediaId: input.mediaId });
  }
  const about = (row: Row) => ({
    summary: kind.label(row),
    entityType: name,
    entityId: row.id,
  });
  const update = (tx: Pick<Database, 'update'>, row: Row, values: Record<string, unknown>) =>
    tx
      .update(table)
      .set({ ...values, updatedAt: nextVersion(row.updatedAt) })
      .where(eq(columns.id, row.id));

  return [
    route(access, 'get', base, async ({ req }) => {
      const { q, status, categoryId, page } = itemQuerySchema.parse(req.query);
      // "%" and "_" are ordinary characters for the person who searches
      const pattern = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
      const [state] = Object.entries(kind.statusToRow(status ?? 'draft'));
      const byStatus =
        status && state
          ? eq(
              (table as unknown as Record<string, SQLiteColumn>)[state[0]] as SQLiteColumn,
              state[1],
            )
          : undefined;
      const where = and(
        exists,
        q
          ? or(...kind.search.map((column) => sql`${like(column, pattern)} escape '\\'`))
          : undefined,
        byStatus,
        categoryId && columns.group ? eq(columns.group, categoryId) : undefined,
      );
      const [rows, totals] = await db.batch([
        db
          .select()
          .from(table)
          .where(where)
          .orderBy(...inOrder)
          .limit(ITEM_PAGE_SIZE)
          .offset((page - 1) * ITEM_PAGE_SIZE),
        db.select({ total: count() }).from(table).where(where),
      ]);
      return { items: await present(db, rows as Row[]), total: totals[0]?.total ?? 0 };
    }),

    route(access, 'get', `${base}/:id`, async ({ req }) =>
      presentOne(db, (await getRow(db, req.params.id)).id),
    ),

    // New entries are drafts, so nothing half finished reaches the next publication
    route(access, 'post', base, async ({ req, res, user }) => {
      const input = parse(req.body);
      const item = await db.transaction(async (tx) => {
        await check(tx, input, null);
        const id = ulid();
        const values = kind.toRow(input);
        const inGroup = columns.group ? eq(columns.group, values.categoryId) : undefined;
        const [last] = await tx
          .select({ position: max(columns.position) })
          .from(table)
          .where(and(exists, inGroup));
        await tx.insert(table).values({
          ...values,
          ...(await kind.onCreate?.(tx, input, id)),
          ...kind.statusToRow('draft'),
          id,
          position: Number(last?.position ?? -1) + 1,
        } as never);
        await auditEntry(tx, originOf(req, user.id), {
          action: 'content.created',
          ...about(await getRow(tx, id)),
        });
        return presentOne(tx, id);
      });
      res.status(201);
      return item;
    }),

    route(access, 'put', `${base}/:id`, async ({ req, user }) => {
      const { seenAt } = seen.parse(req.body);
      const input = parse(req.body);
      return db.transaction(async (tx) => {
        const row = await getRow(tx, req.params.id);
        requireSeen(row.updatedAt, seenAt);
        await check(tx, input, row.id);
        const fields = changedFields(row, kind.toRow(input));
        if (fields.length) {
          await update(tx, row, kind.toRow(input));
          await auditEntry(tx, originOf(req, user.id), {
            action: 'content.updated',
            ...about(await getRow(tx, row.id)),
            changes: { fields },
          });
        }
        return presentOne(tx, row.id);
      });
    }),

    route(access, 'patch', `${base}/:id/status`, async ({ req, user }) => {
      const { status } = changeStatusSchema.parse(req.body);
      return db.transaction(async (tx) => {
        const row = await getRow(tx, req.params.id);
        const before = kind.isPublished(row) ? 'published' : 'draft';
        if (before !== status) {
          await update(tx, row, kind.statusToRow(status));
          await auditEntry(tx, originOf(req, user.id), {
            action: 'content.updated',
            ...about(row),
            changes: { status: { from: before, to: status } },
          });
        }
        return presentOne(tx, row.id);
      });
    }),

    route(access, 'post', `${base}/:id/move`, async ({ req, user }) => {
      const { direction } = moveItemSchema.parse(req.body);
      await db.transaction(async (tx) => {
        const row = await getRow(tx, req.params.id);
        const group = columns.group && eq(columns.group, row.categoryId);
        const rows = (await select(tx, group)) as Row[];
        const from = rows.findIndex(({ id }) => id === row.id);
        const to = from + (direction === 'up' ? -1 : 1);
        const other = rows[to];
        // Already first or last. Two fast clicks are no mistake
        if (!other) return;
        [rows[from], rows[to]] = [other, row];
        for (const [position, { id, position: before }] of rows.entries()) {
          if (before === position) continue;
          // The version stays: an open form of this entry is still up to date
          await tx
            .update(table)
            .set({ position, updatedAt: sql`${columns.updatedAt}` } as never)
            .where(eq(columns.id, id));
        }
        await auditEntry(tx, originOf(req, user.id), {
          action: 'content.updated',
          ...about(row),
          changes: { fields: ['position'] },
        });
      });
    }),

    route(access, 'delete', `${base}/:id`, async ({ req, user }) => {
      await db.transaction(async (tx) => {
        const row = await getRow(tx, req.params.id);
        const names = (await kind.usedBy?.(tx, row.id)) ?? [];
        if (names.length) {
          throw new HttpError('conflict', `Products still use this: ${names.join(', ')}`, {
            id: 'in_use',
          });
        }
        if (columns.deletedAt) await update(tx, row, { deletedAt: new Date() });
        else await tx.delete(table).where(eq(columns.id, row.id));
        await auditEntry(tx, originOf(req, user.id), { action: 'content.deleted', ...about(row) });
      });
    }),
  ];
}
