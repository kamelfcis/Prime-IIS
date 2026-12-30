import {
  adminUsers,
  auditLogs,
  inquiries,
  inquiryNotes,
  quotations,
  type Database,
} from '@prime/database';
import {
  INQUIRY_PAGE_SIZE,
  INQUIRY_STATUSES,
  inquiryNoteSchema,
  inquiryQuerySchema,
  inquiryStatusSchema,
  newInquirySchema,
  previewEmailSchema,
  replySchema,
  type Inquiry,
  type InquiryRow,
  type InquiryStatus,
} from '@prime/shared';
import { and, asc, count, desc, eq, like, or, sql } from 'drizzle-orm';
import { ulid } from 'ulid';
import { HttpError } from '../../http/errors';
import { createLimiter } from '../../http/limiter';
import { route, type Route } from '../../http/routes';
import { auditEntry } from '../audit/write';
import type { ModuleContext } from '../index';
import { nextReference, searchPattern } from '../references';

type Row = typeof inquiries.$inferSelect;
const toRow = (row: Row): InquiryRow => ({
  id: row.id,
  reference: row.reference,
  need: row.need,
  company: row.company,
  contactName: row.contactName,
  message: row.message,
  status: row.status,
  createdAt: row.createdAt.toISOString(),
});

export async function getInquiry(db: Pick<Database, 'select'>, id: unknown): Promise<Row> {
  const [row] = await db
    .select()
    .from(inquiries)
    .where(eq(inquiries.id, String(id)));
  if (!row) throw new HttpError('not_found', 'This request does not exist');
  return row;
}

export function inquiryRoutes({ db, mailer, ipHashOf, originOf }: ModuleContext): Route[] {
  const limit = createLimiter({ max: 5, windowMs: 10 * 60_000 });

  /** The audit log already holds every change of the status, so there is no second list. */
  async function readHistory(id: string): Promise<Inquiry['history']> {
    const rows = await db
      .select({ entry: auditLogs, actorName: adminUsers.name })
      .from(auditLogs)
      .leftJoin(adminUsers, eq(adminUsers.id, auditLogs.actorId))
      .where(
        and(
          eq(auditLogs.entityType, 'inquiries'),
          eq(auditLogs.entityId, id),
          eq(auditLogs.action, 'inquiry.status'),
        ),
      )
      .orderBy(asc(auditLogs.createdAt), asc(auditLogs.id));
    const known = (value: unknown) => INQUIRY_STATUSES.find((status) => status === value);
    return rows.flatMap(({ entry, actorName }) => {
      const change = entry.changes?.status as { from?: unknown; to?: unknown } | undefined;
      const [from, to] = [known(change?.from), known(change?.to)];
      if (!from || !to) return [];
      return [{ id: entry.id, from, to, actorName, createdAt: entry.createdAt.toISOString() }];
    });
  }
  async function present(id: string): Promise<Inquiry> {
    const row = await getInquiry(db, id);
    const [notes, offers, history] = await Promise.all([
      db
        .select({ note: inquiryNotes, authorName: adminUsers.name })
        .from(inquiryNotes)
        .leftJoin(adminUsers, eq(adminUsers.id, inquiryNotes.authorId))
        .where(eq(inquiryNotes.inquiryId, id))
        .orderBy(asc(inquiryNotes.createdAt), asc(inquiryNotes.id)),
      db
        .select({ id: quotations.id, reference: quotations.reference, status: quotations.status })
        .from(quotations)
        .where(eq(quotations.inquiryId, id))
        .orderBy(asc(quotations.reference)),
      readHistory(id),
    ]);
    return {
      ...toRow(row),
      phone: row.phone,
      email: row.email,
      language: row.language,
      template: row.sourceTemplate,
      notes: notes.map(({ note, authorName }) => ({
        id: note.id,
        authorName,
        body: note.body,
        createdAt: note.createdAt.toISOString(),
      })),
      history,
      quotations: offers,
    };
  }

  return [
    route('public', 'post', '/inquiries', async ({ req, res }) => {
      const { homepage, template, ...values } = newInquirySchema.parse(req.body);
      limit(ipHashOf(req));
      res.status(201);
      // The program believes that it worked and does not try another way
      if (homepage) return { reference: 'REQ' };
      const reference = await db.transaction(async (tx) => {
        const next = await nextReference(tx, 'inquiry');
        const id = ulid();
        await tx
          .insert(inquiries)
          .values({ ...values, id, reference: next, sourceTemplate: template });
        await mailer.queueForTeam(tx, {
          key: `inquiry.new:${id}`,
          template: 'inquiry.new',
          subject: next,
          entity: { type: 'inquiries', id },
        });
        return next;
      });
      mailer.kick();
      return { reference };
    }),

    route('inquiries.manage', 'get', '/inquiries', async ({ req }) => {
      const { q, status, page } = inquiryQuerySchema.parse(req.query);
      const pattern = searchPattern(q);
      const columns = [
        inquiries.reference,
        inquiries.company,
        inquiries.contactName,
        inquiries.phone,
        inquiries.email,
        inquiries.message,
      ];
      const where = and(
        status ? eq(inquiries.status, status) : undefined,
        q ? or(...columns.map((column) => sql`${like(column, pattern)} escape '\\'`)) : undefined,
      );
      const [rows, totals] = await db.batch([
        db
          .select()
          .from(inquiries)
          .where(where)
          .orderBy(desc(inquiries.createdAt), desc(inquiries.id))
          .limit(INQUIRY_PAGE_SIZE)
          .offset((page - 1) * INQUIRY_PAGE_SIZE),
        db.select({ total: count() }).from(inquiries).where(where),
      ]);
      return { inquiries: rows.map(toRow), total: totals[0]?.total ?? 0 };
    }),

    route('inquiries.manage', 'get', '/inquiries/:id', ({ req }) => present(String(req.params.id))),

    route('inquiries.manage', 'patch', '/inquiries/:id/status', async ({ req, user }) => {
      const { status, current } = inquiryStatusSchema.parse(req.body);
      const id = String(req.params.id);
      await db.transaction(async (tx) => {
        const row = await getInquiry(tx, id);
        if (row.status !== current) {
          throw new HttpError('conflict', 'Someone else changed this in the meantime');
        }
        if (status === current) return;
        await setInquiryStatus(tx, row, status, originOf(req, user.id));
      });
      return present(id);
    }),

    route('inquiries.manage', 'post', '/inquiries/:id/reply/preview', async ({ req }) => {
      const { message } = previewEmailSchema.parse(req.body);
      const row = await getInquiry(db, req.params.id);
      const { subject, html } = await mailer.compose({
        template: 'inquiry.reply',
        language: row.language,
        entityId: row.id,
        message,
        withFiles: false,
      });
      return { subject, html, attachment: null };
    }),

    /** An answer by email. It also stays with the request, as a note. */
    route('inquiries.manage', 'post', '/inquiries/:id/reply', async ({ req, user }) => {
      const { key, message } = replySchema.parse(req.body);
      if (!mailer.isReady) throw new HttpError('unavailable', 'Sending emails is not set up');
      const id = String(req.params.id);
      const origin = originOf(req, user.id);
      await db.transaction(async (tx) => {
        const row = await getInquiry(tx, id);
        if (!row.email) {
          throw new HttpError('conflict', 'The customer left no email', { id: 'no_email' });
        }
        const isNew = await mailer.queue(tx, {
          key: `inquiry.reply:${id}:${key}`,
          template: 'inquiry.reply',
          language: row.language,
          recipient: row.email,
          subject: row.reference,
          entity: { type: 'inquiries', id },
          message,
          sentBy: user.id,
        });
        if (!isNew) return;
        await tx
          .insert(inquiryNotes)
          .values({ id: ulid(), inquiryId: id, authorId: user.id, body: `✉ ${message}` });
        if (row.status === 'new') await setInquiryStatus(tx, row, 'in_progress', origin);
        await auditEntry(tx, origin, {
          action: 'email.queued',
          summary: row.email,
          entityType: 'inquiries',
          entityId: id,
        });
      });
      mailer.kick();
      return present(id);
    }),

    route('inquiries.manage', 'post', '/inquiries/:id/notes', async ({ req, res, user }) => {
      const { body } = inquiryNoteSchema.parse(req.body);
      const row = await getInquiry(db, req.params.id);
      await db.insert(inquiryNotes).values({
        id: ulid(),
        inquiryId: row.id,
        authorId: user.id,
        body,
      });
      res.status(201);
      return present(row.id);
    }),
  ];
}

/** Belongs in a transaction. The audit entry is also the history of the request. */
export async function setInquiryStatus(
  tx: Pick<Database, 'update' | 'insert'>,
  row: Row,
  status: InquiryStatus,
  origin: Parameters<typeof auditEntry>[1],
): Promise<void> {
  await tx.update(inquiries).set({ status }).where(eq(inquiries.id, row.id));
  await auditEntry(tx, origin, {
    action: 'inquiry.status',
    summary: row.reference,
    entityType: 'inquiries',
    entityId: row.id,
    changes: { status: { from: row.status, to: status } },
  });
}
