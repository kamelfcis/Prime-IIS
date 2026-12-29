import { adminUsers, roles } from '@prime/database';
import {
  changePasswordSchema,
  loginSchema,
  meSchema,
  preferencesSchema,
  type Me,
} from '@prime/shared';
import { eq, sql } from 'drizzle-orm';
import { HttpError } from '../../http/errors';
import { route, type Route, type SignedInUser } from '../../http/routes';
import type { ModuleContext } from '../index';
import { auditEntry } from '../audit/write';
import { deleteOldAttempts, startAttempt } from './attempts';
import { hashPassword, requireGoodPassword, verifyPassword } from './passwords';

/** Without the session, which stays on the server. */
const publicUser = (user: SignedInUser): Me => meSchema.parse(user);

export function authRoutes({ db, hash, sessions, originOf, ipHashOf }: ModuleContext): Route[] {
  return [
    route('public', 'post', '/auth/login', async ({ req, res }) => {
      const { email, password } = loginSchema.parse(req.body);
      const ipHash = ipHashOf(req);
      const attempt = await startAttempt(db, { emailHash: hash(email), ipHash });
      const [found] = await db
        .select({ user: adminUsers, role: roles.key })
        .from(adminUsers)
        .innerJoin(roles, eq(roles.id, adminUsers.roleId))
        .where(eq(sql`lower(${adminUsers.email})`, email));
      const matches = await verifyPassword(found?.user.passwordHash, password);
      const user = found?.user;

      if (!user || !matches || user.status !== 'active') {
        // Unknown addresses stay out of the audit log, because a stranger can invent any number
        if (user) {
          const about = { summary: user.email, entityType: 'admin_users', entityId: user.id };
          const origin = originOf(req, null);
          await db.batch([
            auditEntry(db, origin, { action: 'auth.login_failed', ...about }),
            ...(attempt.isLast
              ? [auditEntry(db, origin, { action: 'auth.login_limited', ...about })]
              : []),
          ]);
        }
        // The same words for every reason
        throw new HttpError('invalid_credentials', 'The email or password is wrong');
      }

      await attempt.succeeded();
      const session = sessions.prepare(user.id, req, ipHash);
      const previous = sessions.currentHash(req);
      await db.batch([
        session.insert,
        db.update(adminUsers).set({ lastLoginAt: new Date() }).where(eq(adminUsers.id, user.id)),
        auditEntry(db, originOf(req, user.id), { action: 'auth.login', summary: user.email }),
        ...(previous ? [sessions.end(previous)] : []),
        // A good moment to tidy up: rare, and nobody waits long
        sessions.deleteExpired(),
        deleteOldAttempts(db),
      ]);
      // The password can be replaced while it is being checked. That must close this session too
      const [current] = await db
        .select({ passwordHash: adminUsers.passwordHash })
        .from(adminUsers)
        .where(eq(adminUsers.id, user.id));
      if (current?.passwordHash !== user.passwordHash) {
        await session.cancel();
        throw new HttpError('invalid_credentials', 'The email or password is wrong');
      }
      session.send(res);
      return undefined;
    }),

    route('account', 'post', '/auth/logout', async ({ req, res, user }) => {
      await db.batch([
        sessions.end(user.sessionHash),
        auditEntry(db, originOf(req, user.id), { action: 'auth.logout', summary: user.email }),
      ]);
      sessions.clearCookie(res);
      return undefined;
    }),

    route('account', 'get', '/auth/me', ({ user }) => publicUser(user)),

    route('account', 'patch', '/auth/me', async ({ req, user }) => {
      const { language = user.language, sidebar = user.sidebar } = preferencesSchema.parse(
        req.body,
      );
      await db
        .update(adminUsers)
        .set({ uiLanguage: language, uiPreferences: { sidebar } })
        .where(eq(adminUsers.id, user.id));
      return publicUser({ ...user, language, sidebar });
    }),

    route('account', 'post', '/auth/password', async ({ req, res, user }) => {
      const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
      requireGoodPassword(newPassword, user);
      const ipHash = ipHashOf(req);
      // Someone at an open computer must not be able to guess the password here
      const attempt = await startAttempt(db, { emailHash: hash(user.email), ipHash });
      const stored = await db.query.adminUsers.findFirst({ where: eq(adminUsers.id, user.id) });
      if (!(await verifyPassword(stored?.passwordHash, currentPassword))) {
        throw new HttpError('validation_failed', 'The current password is wrong', {
          currentPassword: 'wrong',
        });
      }
      await attempt.succeeded();
      if (newPassword === currentPassword) {
        throw new HttpError('validation_failed', 'Choose a new password', { newPassword: 'same' });
      }
      const session = sessions.prepare(user.id, req, ipHash);
      await db.batch([
        db
          .update(adminUsers)
          .set({ passwordHash: await hashPassword(newPassword), mustChangePassword: false })
          .where(eq(adminUsers.id, user.id)),
        // Every other device must sign in again
        sessions.endAll(user.id),
        session.insert,
        auditEntry(db, originOf(req, user.id), {
          action: 'auth.password_changed',
          summary: user.email,
        }),
      ]);
      session.send(res);
      return undefined;
    }),
  ];
}
