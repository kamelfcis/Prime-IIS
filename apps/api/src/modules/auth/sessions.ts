import { createHash, randomBytes } from 'node:crypto';
import { adminUsers, rolePermissions, roles, sessions, type Database } from '@prime/database';
import { SIDEBAR_STATES, type SidebarState } from '@prime/shared';
import { and, eq, gt, lt, or } from 'drizzle-orm';
import type { CookieOptions, Request, Response } from 'express';
import type { SignedInUser } from '../../http/routes';

const MINUTE = 60_000;
const IDLE_MS = 12 * 60 * MINUTE;
const LIFETIME_MS = 7 * 24 * 60 * MINUTE;
/** Not on every request, to save database writes. */
const TOUCH_MS = 5 * MINUTE;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const idleLimit = () => new Date(Date.now() - IDLE_MS);

export function createSessions({ db, secureCookie }: { db: Database; secureCookie: boolean }) {
  // Browsers accept a __Host- cookie only from this exact host over HTTPS. Localhost has no HTTPS
  const name = secureCookie ? '__Host-prime_session' : 'prime_session';
  const cookie: CookieOptions = {
    httpOnly: true,
    secure: secureCookie,
    sameSite: 'strict',
    path: '/',
  };

  function readToken(req: Request): string | null {
    for (const part of (req.headers.cookie ?? '').split(';')) {
      const [key, value] = part.trim().split('=', 2);
      if (key === name && value) return value;
    }
    return null;
  }

  return {
    /** The hash of the session this browser already has, if any. */
    currentHash(req: Request): string | null {
      const token = readToken(req);
      return token ? hashToken(token) : null;
    },

    /** A new session for a batch, and the function that hands it to the browser. */
    prepare(userId: string, req: Request, ipHash: string) {
      const token = randomBytes(32).toString('base64url');
      const now = Date.now();
      return {
        insert: db.insert(sessions).values({
          idHash: hashToken(token),
          userId,
          lastSeenAt: new Date(now),
          expiresAt: new Date(now + LIFETIME_MS),
          ipHash,
          userAgent: req.get('user-agent')?.slice(0, 200) ?? null,
        }),
        cancel: () => db.delete(sessions).where(eq(sessions.idHash, hashToken(token))),
        send: (res: Response) => void res.cookie(name, token, { ...cookie, maxAge: LIFETIME_MS }),
      };
    },

    clearCookie: (res: Response) => void res.clearCookie(name, cookie),
    end: (idHash: string) => db.delete(sessions).where(eq(sessions.idHash, idHash)),
    endAll: (userId: string, using: Pick<Database, 'delete'> = db) =>
      using.delete(sessions).where(eq(sessions.userId, userId)),
    deleteExpired: () =>
      db
        .delete(sessions)
        .where(or(lt(sessions.expiresAt, new Date()), lt(sessions.lastSeenAt, idleLimit()))),

    /** Reads the user and the rights again on every request, so a change works at once. */
    async findUser(req: Request): Promise<SignedInUser | null> {
      const token = readToken(req);
      if (!token) return null;
      const sessionHash = hashToken(token);
      const rows = await db
        .select({
          user: adminUsers,
          role: roles.key,
          permission: rolePermissions.permissionKey,
          lastSeenAt: sessions.lastSeenAt,
        })
        .from(sessions)
        .innerJoin(adminUsers, eq(adminUsers.id, sessions.userId))
        .innerJoin(roles, eq(roles.id, adminUsers.roleId))
        .leftJoin(rolePermissions, eq(rolePermissions.roleId, roles.id))
        .where(
          and(
            eq(sessions.idHash, sessionHash),
            gt(sessions.expiresAt, new Date()),
            gt(sessions.lastSeenAt, idleLimit()),
            eq(adminUsers.status, 'active'),
          ),
        );
      const first = rows[0];
      if (!first) return null;
      if (first.lastSeenAt.getTime() < Date.now() - TOUCH_MS) {
        await db
          .update(sessions)
          .set({ lastSeenAt: new Date() })
          .where(eq(sessions.idHash, sessionHash));
      }
      const { user } = first;
      const sidebar = user.uiPreferences.sidebar as SidebarState;
      return {
        sessionHash,
        id: user.id,
        email: user.email,
        name: user.name,
        role: first.role,
        permissions: rows.flatMap(({ permission }) => (permission ? [permission] : [])),
        language: user.uiLanguage,
        sidebar: SIDEBAR_STATES.includes(sidebar) ? sidebar : 'expanded',
        mustChangePassword: user.mustChangePassword,
      };
    },
  };
}
export type Sessions = ReturnType<typeof createSessions>;
