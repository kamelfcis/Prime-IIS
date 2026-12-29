import { loginAttempts, type Database } from '@prime/database';
import { and, count, desc, eq, gt, lt, min } from 'drizzle-orm';
import { HttpError } from '../../http/errors';

const WINDOW_MS = 15 * 60_000;
export const ACCOUNT_LIMIT = 5;
export const ADDRESS_LIMIT = 20;
const KEEP_MS = 24 * 60 * 60_000;

type Who = { emailHash: string; ipHash: string };
export type Attempt = {
  /** Call when the password was right. */
  succeeded: () => Promise<unknown>;
  /** True when this attempt used up the last try of the account. */
  isLast: boolean;
};

/**
 * Counts a password attempt before the password is checked, so many requests at the same
 * moment cannot pass the limit together. It counts as failed until told otherwise.
 */
export async function startAttempt(db: Database, who: Who): Promise<Attempt> {
  const [row] = await db
    .insert(loginAttempts)
    .values({ ...who, success: false })
    .returning();
  if (!row) throw new Error('The attempt was not stored');
  const mine = eq(loginAttempts.id, row.id);

  const [lastSuccess] = await db
    .select({ at: loginAttempts.createdAt })
    .from(loginAttempts)
    .where(and(eq(loginAttempts.emailHash, who.emailHash), eq(loginAttempts.success, true)))
    .orderBy(desc(loginAttempts.createdAt))
    .limit(1);
  const windowStart = Date.now() - WINDOW_MS;
  // Signing in clears the failures of the account, but not those of the address
  const accountStart = Math.max(windowStart, lastSuccess?.at.getTime() ?? 0);
  const failures = async (column: 'emailHash' | 'ipHash', since: number) => {
    const [result] = await db
      .select({ total: count(), oldest: min(loginAttempts.createdAt) })
      .from(loginAttempts)
      .where(
        and(
          eq(loginAttempts[column], who[column]),
          eq(loginAttempts.success, false),
          gt(loginAttempts.createdAt, new Date(since)),
        ),
      );
    return { total: result?.total ?? 0, oldest: result?.oldest ?? new Date() };
  };
  const [account, address] = await Promise.all([
    failures('emailHash', accountStart),
    failures('ipHash', windowStart),
  ]);

  const limited = [
    ...(account.total > ACCOUNT_LIMIT ? [account] : []),
    ...(address.total > ADDRESS_LIMIT ? [address] : []),
  ];
  if (limited.length) {
    // A refused attempt does not extend the wait
    await db.delete(loginAttempts).where(mine);
    const until = Math.max(...limited.map(({ oldest }) => oldest.getTime())) + WINDOW_MS;
    throw new HttpError('too_many_attempts', 'Too many attempts. Try again later', undefined, {
      retryAfterSeconds: Math.max(1, Math.ceil((until - Date.now()) / 1000)),
    });
  }
  return {
    isLast: account.total === ACCOUNT_LIMIT,
    succeeded: () => db.update(loginAttempts).set({ success: true }).where(mine),
  };
}

export const forgetFailures = (db: Database, emailHash: string) =>
  db.delete(loginAttempts).where(eq(loginAttempts.emailHash, emailHash));
export const deleteOldAttempts = (db: Database) =>
  db.delete(loginAttempts).where(lt(loginAttempts.createdAt, new Date(Date.now() - KEEP_MS)));
