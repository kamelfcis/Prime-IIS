import { adminUsers, roles, type Database } from '@prime/database';
import {
  createUserSchema,
  updateUserSchema,
  type TemporaryPassword,
  type User,
} from '@prime/shared';
import { and, asc, count, eq, sql } from 'drizzle-orm';
import { HttpError } from '../../http/errors';
import { route, type Route } from '../../http/routes';
import type { ModuleContext } from '../index';
import { auditEntry } from '../audit/write';
import { forgetFailures } from '../auth/attempts';
import { hashPassword, temporaryPassword } from '../auth/passwords';

const selectUsers = (db: Pick<Database, 'select'>) =>
  db
    .select({ user: adminUsers, role: roles.key })
    .from(adminUsers)
    .innerJoin(roles, eq(roles.id, adminUsers.roleId));
type Row = Awaited<ReturnType<typeof selectUsers>>[number];

/** Named one by one, so the password hash can never slip in. */
const present = ({ user, role }: Row): User => ({
  id: user.id,
  email: user.email,
  name: user.name,
  role,
  status: user.status,
  mustChangePassword: user.mustChangePassword,
  lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
});

async function getUser(db: Pick<Database, 'select'>, id: unknown): Promise<Row> {
  const [row] = await selectUsers(db).where(eq(adminUsers.id, String(id)));
  if (!row) throw new HttpError('not_found', 'This user does not exist');
  return row;
}

export function userRoutes({ db, hash, sessions, originOf }: ModuleContext): Route[] {
  return [
    route('users.manage', 'get', '/users', async () => ({
      users: (await selectUsers(db).orderBy(asc(adminUsers.createdAt))).map(present),
    })),

    route('users.manage', 'post', '/users', async ({ req, res, user: actor }) => {
      const { role, ...person } = createUserSchema.parse(req.body);
      const password = temporaryPassword();
      const passwordHash = await hashPassword(password);
      const user = await db.transaction(async (tx) => {
        const [taken] = await selectUsers(tx).where(
          eq(sql`lower(${adminUsers.email})`, person.email),
        );
        if (taken) {
          throw new HttpError('conflict', 'This email already has an account', { email: 'taken' });
        }
        const [created] = await tx
          .insert(adminUsers)
          .values({ ...person, roleId: `role-${role}`, passwordHash, mustChangePassword: true })
          .returning();
        if (!created) throw new Error('The user was not stored');
        await auditEntry(tx, originOf(req, actor.id), {
          action: 'user.created',
          summary: person.email,
          entityType: 'admin_users',
          entityId: created.id,
          changes: { role },
        });
        return created;
      });
      res.status(201);
      return {
        user: present({ user, role }),
        temporaryPassword: password,
      } satisfies TemporaryPassword;
    }),

    route('users.manage', 'patch', '/users/:id', async ({ req, user: actor }) => {
      const { role, ...rest } = updateUserSchema.parse(req.body);
      return db.transaction(async (tx) => {
        const before = await getUser(tx, req.params.id);
        const { user } = before;
        if (user.id === actor.id && (role ?? before.role) !== before.role) {
          throw new HttpError('conflict', 'You cannot change your own role');
        }
        if (user.id === actor.id && rest.status === 'disabled') {
          throw new HttpError('conflict', 'You cannot disable your own account');
        }
        await tx
          .update(adminUsers)
          .set({ ...rest, ...(role ? { roleId: `role-${role}` } : {}), updatedAt: new Date() })
          .where(eq(adminUsers.id, user.id));
        const after = await getUser(tx, user.id);

        // Two owners could remove each other at the same moment
        const [owners] = await tx
          .select({ total: count() })
          .from(adminUsers)
          .where(and(eq(adminUsers.roleId, 'role-owner'), eq(adminUsers.status, 'active')));
        if (!owners?.total) throw new HttpError('conflict', 'One active owner must remain');

        if (after.user.status === 'disabled') await sessions.endAll(user.id, tx);
        const [old, current] = [present(before), present(after)];
        const changes = Object.fromEntries(
          (['name', 'role', 'status'] as const)
            .filter((key) => old[key] !== current[key])
            .map((key) => [key, { from: old[key], to: current[key] }]),
        );
        if (Object.keys(changes).length) {
          await auditEntry(tx, originOf(req, actor.id), {
            action: 'user.updated',
            summary: user.email,
            entityType: 'admin_users',
            entityId: user.id,
            changes,
          });
        }
        return current;
      });
    }),

    route('users.manage', 'post', '/users/:id/password', async ({ req, user: actor }) => {
      const row = await getUser(db, req.params.id);
      if (row.user.id === actor.id) {
        throw new HttpError('conflict', 'Change your own password on your account page');
      }
      const password = temporaryPassword();
      await db.batch([
        db
          .update(adminUsers)
          .set({ passwordHash: await hashPassword(password), mustChangePassword: true })
          .where(eq(adminUsers.id, row.user.id)),
        sessions.endAll(row.user.id),
        forgetFailures(db, hash(row.user.email.toLowerCase())),
        auditEntry(db, originOf(req, actor.id), {
          action: 'user.password_reset',
          summary: row.user.email,
          entityType: 'admin_users',
          entityId: row.user.id,
        }),
      ]);
      return {
        user: { ...present(row), mustChangePassword: true },
        temporaryPassword: password,
      } satisfies TemporaryPassword;
    }),
  ];
}
