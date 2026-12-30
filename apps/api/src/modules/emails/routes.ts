import { emailMessages } from '@prime/database';
import {
  emailOwnerSchema,
  type EmailEntry,
  type EMAIL_STATUSES as Statuses,
  type Permission,
} from '@prime/shared';
import { and, desc, eq } from 'drizzle-orm';
import { HttpError } from '../../http/errors';
import { requireAccess, route, type Route } from '../../http/routes';
import { auditEntry } from '../audit/write';
import type { ModuleContext } from '../index';

/** Who may see the emails of an entry: those who may work on it. */
const OWNERS = {
  quotations: 'quotations.manage',
  inquiries: 'inquiries.manage',
  profile_requests: 'profiles.approve',
} as const satisfies Record<string, Permission>;
type Row = typeof emailMessages.$inferSelect;
const present = (row: Row): EmailEntry => ({
  id: row.id,
  template: row.templateKey,
  recipient: row.recipient,
  subject: row.subject,
  status: row.status satisfies (typeof Statuses)[number],
  attempts: row.attempts,
  error: row.lastError,
  createdAt: row.createdAt.toISOString(),
});

export const emailRoutes = ({ db, mailer, originOf }: ModuleContext): Route[] => [
  route('account', 'get', '/emails', async ({ req, user }) => {
    const { type, id } = emailOwnerSchema.parse(req.query);
    requireAccess(OWNERS[type], user);
    const rows = await db
      .select()
      .from(emailMessages)
      .where(and(eq(emailMessages.entityType, type), eq(emailMessages.entityId, id)))
      .orderBy(desc(emailMessages.createdAt), desc(emailMessages.id))
      .limit(20);
    return { isReady: mailer.isReady, emails: rows.map(present) };
  }),

  /** Tries a failed email again. It keeps its id, so the provider cannot send it twice. */
  route('account', 'post', '/emails/:id/retry', async ({ req, user }) => {
    const [row] = await db
      .select()
      .from(emailMessages)
      .where(eq(emailMessages.id, String(req.params.id)));
    if (!row) throw new HttpError('not_found', 'This email does not exist');
    requireAccess(OWNERS[row.entityType as keyof typeof OWNERS] ?? 'settings.manage', user);
    if (!mailer.isReady) throw new HttpError('unavailable', 'Sending emails is not set up');
    if (row.status !== 'failed') {
      throw new HttpError('conflict', 'Only a failed email can be tried again');
    }
    await db.transaction(async (tx) => {
      await tx
        .update(emailMessages)
        .set({ status: 'queued', attempts: 0, nextAttemptAt: new Date(), lastError: null })
        .where(and(eq(emailMessages.id, row.id), eq(emailMessages.status, 'failed')));
      await auditEntry(tx, originOf(req, user.id), {
        action: 'email.queued',
        summary: row.recipient,
        entityType: row.entityType ?? 'emails',
        entityId: row.entityId ?? row.id,
      });
    });
    mailer.kick();
  }),
];
