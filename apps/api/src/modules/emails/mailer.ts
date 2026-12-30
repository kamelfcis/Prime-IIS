import {
  companySettings,
  documentLinks,
  emailMessages,
  profileRequests,
  quotations,
  quotationStatusHistory,
  type Database,
} from '@prime/database';
import { EMAIL_TEMPLATES, type EmailTemplate, type Language } from '@prime/shared';
import { and, asc, eq, gte, inArray, lt, lte, ne, or } from 'drizzle-orm';
import type { Logger } from 'pino';
import { ulid } from 'ulid';
import type { ObjectStore } from '../../storage';
import { nextVersion } from '../content/changes';
import { issueLink } from '../profiles/requests';
import { createComposer, type Composer } from './compose';
import { SendError, type EmailSettings, type SendEmail } from './resend';

type Row = typeof emailMessages.$inferSelect;
type Queued = {
  /** The same key is never sent twice. */
  key: string;
  template: EmailTemplate;
  language: Language;
  recipient: string;
  subject: string;
  entity: { type: 'quotations' | 'inquiries' | 'profile_requests'; id: string };
  message?: string | undefined;
  sentBy?: string | undefined;
};
const MINUTE = 60_000;
/** Pauses after each failed try. After the last one, a person decides. */
const PAUSES = [1, 5, 30, 120, 600].map((minutes) => minutes * MINUTE);
const TICK_MS = 20_000;
/** An email that was being sent when the server stopped. The provider knows its id, so a second try is safe. */
const STUCK_MS = 5 * MINUTE;

export type Mailer = {
  /** Whether emails can be sent at all. */
  isReady: boolean;
  compose: Composer;
  /** Belongs in the transaction of the change. Nothing happens without a connected provider. */
  queue: (tx: Pick<Database, 'insert' | 'select'>, email: Queued) => Promise<boolean>;
  /** Tells the team. Without an address in the settings, nobody is told. */
  queueForTeam: (
    tx: Pick<Database, 'insert' | 'select'>,
    email: Omit<Queued, 'recipient' | 'language'>,
  ) => Promise<boolean>;
  /** Sends what waits, right after a change was stored. */
  kick: () => void;
  start: () => void;
  stop: () => void;
  settled: () => Promise<void>;
};

export function createMailer({
  db,
  store,
  hash,
  settings,
  send,
  log,
}: {
  db: Database;
  store: ObjectStore;
  hash: (value: string) => string;
  settings: Pick<EmailSettings, 'allowed'> | null;
  send: SendEmail | null;
  log: Pick<Logger, 'error' | 'info'>;
}): Mailer {
  const compose = createComposer({ db, store });
  const isReady = settings !== null && send !== null;
  let running: Promise<void> = Promise.resolve();
  let timer: NodeJS.Timeout | undefined;

  const queue: Mailer['queue'] = async (tx, email) => {
    if (!isReady) return false;
    const rows = await tx
      .insert(emailMessages)
      .values({
        id: ulid(),
        idempotencyKey: email.key,
        templateKey: email.template,
        language: email.language,
        recipient: email.recipient,
        subject: email.subject,
        entityType: email.entity.type,
        entityId: email.entity.id,
        payload: { message: email.message ?? '', sentBy: email.sentBy ?? null },
        nextAttemptAt: new Date(),
      })
      .onConflictDoNothing()
      .returning({ id: emailMessages.id });
    return rows.length > 0;
  };

  /** Takes one waiting email. The update decides who gets it, so nobody sends it twice. */
  async function claim(): Promise<Row | null> {
    const now = new Date();
    const waits = and(eq(emailMessages.status, 'queued'), lte(emailMessages.nextAttemptAt, now));
    const isStuck = and(
      eq(emailMessages.status, 'sending'),
      lt(emailMessages.updatedAt, new Date(now.getTime() - STUCK_MS)),
    );
    const [next] = await db
      .select()
      .from(emailMessages)
      .where(or(waits, isStuck))
      .orderBy(asc(emailMessages.nextAttemptAt))
      .limit(1);
    if (!next) return null;
    const [mine] = await db
      .update(emailMessages)
      .set({ status: 'sending', attempts: next.attempts + 1, updatedAt: now })
      .where(
        and(
          eq(emailMessages.id, next.id),
          eq(emailMessages.status, next.status),
          eq(emailMessages.attempts, next.attempts),
        ),
      )
      .returning();
    return mine ?? claim();
  }

  async function deliver(row: Row): Promise<string> {
    const template = EMAIL_TEMPLATES.find((known) => known === row.templateKey);
    if (!settings || !send || !template) throw new SendError('not_possible', false);
    if (settings.allowed && !settings.allowed.includes(row.recipient.toLowerCase())) {
      throw new SendError('recipient_not_allowed', false);
    }
    const entityId = row.entityId ?? '';
    let link: string | undefined;
    if (template === 'profile') {
      const [request] = await db
        .select()
        .from(profileRequests)
        .where(eq(profileRequests.id, entityId));
      if (!request) throw new SendError('not_possible', false);
      // Every try has the same link. A first try may have arrived although its answer got lost
      const token = hash(`document-link:${row.id}`);
      link = await db.transaction(async (tx) => {
        const [newer] = await tx
          .select({ hash: documentLinks.tokenHash })
          .from(documentLinks)
          .where(
            and(
              eq(documentLinks.profileRequestId, request.id),
              ne(documentLinks.tokenHash, hash(token)),
              gte(documentLinks.createdAt, row.createdAt),
            ),
          );
        // Someone made another link in the meantime. This one must not end it
        if (newer) throw new SendError('link_replaced', false);
        return issueLink(tx, hash, request, token);
      });
    }
    const [company] = await db.select().from(companySettings);
    const message = typeof row.payload?.message === 'string' ? row.payload.message : '';
    const email = await compose({
      template,
      language: row.language,
      entityId,
      message: message || undefined,
      link,
      withFiles: true,
    });
    const { providerId } = await send({
      ...email,
      id: row.id,
      to: row.recipient,
      replyTo: company?.salesEmail ?? company?.email ?? null,
    });
    return providerId;
  }

  /**
   * An issued quotation counts as sent when its email really left. Looks at what is stored, so a
   * server that stopped in between catches up later, without sending anything again.
   */
  async function finishQuotations(): Promise<void> {
    const rows = await db
      .select({ email: emailMessages, quotation: quotations })
      .from(emailMessages)
      .innerJoin(quotations, eq(quotations.id, emailMessages.entityId))
      .where(
        and(
          eq(emailMessages.templateKey, 'quotation'),
          inArray(emailMessages.status, ['sent', 'delivered']),
          eq(quotations.status, 'issued'),
        ),
      );
    for (const { email, quotation } of rows) {
      await db.transaction(async (tx) => {
        const [changed] = await tx
          .update(quotations)
          .set({ status: 'sent', updatedAt: nextVersion(quotation.updatedAt) })
          .where(and(eq(quotations.id, quotation.id), eq(quotations.status, 'issued')))
          .returning({ id: quotations.id });
        if (!changed) return;
        await tx.insert(quotationStatusHistory).values({
          id: ulid(),
          quotationId: quotation.id,
          fromStatus: 'issued',
          toStatus: 'sent',
          changedBy: typeof email.payload?.sentBy === 'string' ? email.payload.sentBy : null,
          note: email.recipient,
        });
      });
    }
  }

  async function sendWaiting(): Promise<void> {
    for (let row = await claim(); row; row = await claim()) {
      const mine = eq(emailMessages.id, row.id);
      try {
        const providerId = await deliver(row);
        await db
          .update(emailMessages)
          .set({ status: 'sent', providerId, lastError: null, nextAttemptAt: null })
          .where(mine);
        log.info({ email: row.id, template: row.templateKey }, 'email sent');
      } catch (error) {
        const code = error instanceof SendError ? error.code : 'internal';
        const isTemporary = error instanceof SendError ? error.isTemporary : true;
        const pause = isTemporary ? PAUSES[row.attempts - 1] : undefined;
        await db
          .update(emailMessages)
          .set({
            status: pause ? 'queued' : 'failed',
            lastError: code,
            nextAttemptAt: pause ? new Date(Date.now() + pause) : null,
          })
          .where(mine);
        log.error(
          { err: error instanceof SendError ? undefined : error, email: row.id, code },
          'email not sent',
        );
      }
      await finishQuotations();
    }
  }
  function kick(): void {
    if (!isReady) return;
    running = running
      .then(sendWaiting)
      .then(finishQuotations)
      .catch((err: unknown) => {
        log.error({ err }, 'the email queue could not be read');
      });
  }

  return {
    isReady,
    compose,
    queue,
    async queueForTeam(tx, email) {
      const [company] = await tx.select().from(companySettings);
      const recipient = company?.salesEmail ?? company?.email;
      return recipient ? queue(tx, { ...email, recipient, language: 'ar' }) : false;
    },
    kick,
    start() {
      if (!isReady) return;
      kick();
      timer = setInterval(kick, TICK_MS);
      timer.unref();
    },
    stop: () => clearInterval(timer),
    settled: () => running,
  };
}
