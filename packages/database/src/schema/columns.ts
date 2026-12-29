import { sql, type SQL } from 'drizzle-orm';
import {
  check,
  integer,
  text,
  type AnySQLiteColumn,
  type CheckBuilder,
} from 'drizzle-orm/sqlite-core';
import { ulid } from 'ulid';

export const id = () =>
  text('id')
    .primaryKey()
    .$defaultFn(() => ulid());
/** Whole milliseconds in UTC. */
export const time = (name: string) => integer(name, { mode: 'timestamp_ms' });
export const now = (name: string) =>
  time(name)
    .notNull()
    .$defaultFn(() => new Date());
export const createdAt = () => now('created_at');
export const updatedAt = () => now('updated_at').$onUpdateFn(() => new Date());
export const deletedAt = () => time('deleted_at');
export const flag = (name: string) => integer(name, { mode: 'boolean' });
export const json = <T>(name: string) => text(name, { mode: 'json' }).$type<T>();
export type JsonObject = Record<string, unknown>;

/** The values come from our own lists, never from input. */
export const oneOf = (
  name: string,
  column: AnySQLiteColumn,
  values: readonly string[],
): CheckBuilder =>
  check(name, sql`${column} in (${sql.raw(values.map((value) => `'${value}'`).join(', '))})`);
export const isFlag = (name: string, column: AnySQLiteColumn): CheckBuilder =>
  check(name, sql`${column} in (0, 1)`);
export const isJson = (name: string, column: AnySQLiteColumn): CheckBuilder =>
  check(name, sql`${column} is null or json_valid(${column})`);
export const isBasisPoints = (name: string, column: AnySQLiteColumn): CheckBuilder =>
  check(name, sql`${column} between 0 and 10000`);
export const notDeleted = (column: AnySQLiteColumn): SQL => sql`${column} is null`;
