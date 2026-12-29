import { LANGUAGES, USER_STATUSES, type Permission, type RoleKey } from '@prime/shared';
import { sql } from 'drizzle-orm';
import { index, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import {
  createdAt,
  flag,
  id,
  isFlag,
  isJson,
  json,
  oneOf,
  time,
  updatedAt,
  type JsonObject,
} from './columns';

export const roles = sqliteTable(
  'roles',
  {
    id: id(),
    key: text('key').$type<RoleKey>().notNull().unique(),
    nameEn: text('name_en').notNull(),
    nameAr: text('name_ar').notNull(),
    isSystem: flag('is_system').notNull().default(false),
  },
  (t) => [isFlag('ck_roles_system', t.isSystem)],
);

export const permissions = sqliteTable('permissions', {
  key: text('key').$type<Permission>().primaryKey(),
  description: text('description').notNull(),
});

export const rolePermissions = sqliteTable(
  'role_permissions',
  {
    roleId: text('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    permissionKey: text('permission_key')
      .$type<Permission>()
      .notNull()
      .references(() => permissions.key, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.roleId, t.permissionKey] })],
);

export const adminUsers = sqliteTable(
  'admin_users',
  {
    id: id(),
    email: text('email').notNull(),
    name: text('name').notNull(),
    passwordHash: text('password_hash').notNull(),
    roleId: text('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'restrict' }),
    status: text('status', { enum: USER_STATUSES }).notNull().default('active'),
    uiLanguage: text('ui_language', { enum: LANGUAGES }).notNull().default('ar'),
    uiPreferences: json<JsonObject>('ui_preferences').notNull().default({}),
    /** Set when someone else chose the password. */
    mustChangePassword: flag('must_change_password').notNull().default(false),
    lastLoginAt: time('last_login_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // The same address in other letter case is the same user
    uniqueIndex('ux_users_email').on(sql`lower(${t.email})`),
    index('ix_users_role').on(t.roleId),
    oneOf('ck_users_status', t.status, USER_STATUSES),
    oneOf('ck_users_language', t.uiLanguage, LANGUAGES),
    isJson('ck_users_preferences', t.uiPreferences),
  ],
);
/** Who did something. Stays empty when the account is gone. */
export const userRef = (name: string) =>
  text(name).references(() => adminUsers.id, { onDelete: 'set null' });

export const sessions = sqliteTable(
  'sessions',
  {
    /** Hash of the session id. The id itself is only in the user's cookie. */
    idHash: text('id_hash').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => adminUsers.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
    lastSeenAt: time('last_seen_at').notNull(),
    expiresAt: time('expires_at').notNull(),
    ipHash: text('ip_hash'),
    userAgent: text('user_agent'),
  },
  (t) => [index('ix_sessions_user').on(t.userId), index('ix_sessions_expiry').on(t.expiresAt)],
);

export const loginAttempts = sqliteTable(
  'login_attempts',
  {
    id: id(),
    emailHash: text('email_hash').notNull(),
    ipHash: text('ip_hash').notNull(),
    success: flag('success').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('ix_login_email').on(t.emailHash, t.createdAt),
    index('ix_login_ip').on(t.ipHash, t.createdAt),
    isFlag('ck_login_success', t.success),
  ],
);
