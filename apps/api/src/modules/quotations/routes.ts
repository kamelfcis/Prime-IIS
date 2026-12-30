import {
  adminUsers,
  companySettings,
  mediaAssets,
  quotationItems,
  quotations,
  quotationStatusHistory,
  type Database,
} from '@prime/database';
import {
  createQuotationSchema,
  issueQuotationSchema,
  previewEmailSchema,
  sendQuotationSchema,
  NEXT_QUOTATION_STATUSES,
  QUOTATION_PAGE_SIZE,
  quotationInputSchema,
  quotationQuerySchema,
  quotationStatusSchema,
  QUOTE_CURRENCIES,
  readValidity,
  seenAtSchema,
  toDecimal,
  totalsOf,
  type Quotation,
  type QuotationForm,
  type QuotationInput,
} from '@prime/shared';
import { and, asc, count, desc, eq, isNull, like, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import { ulid } from 'ulid';
import { z } from 'zod';
import { HttpError } from '../../http/errors';
import { route, type Route } from '../../http/routes';
import { auditEntry, type AuditOrigin } from '../audit/write';
import { nextVersion, requireSeen } from '../content/changes';
import { quotationMessage } from '../emails/compose';
import type { ModuleContext } from '../index';
import { getInquiry, setInquiryStatus } from '../inquiries/routes';
import { newBase, prepareOriginal } from '../media/library';
import { nextReference, searchPattern, todayInCairo } from '../references';
import { drawQuotation, type QuotationDocument } from './document';

type Row = typeof quotations.$inferSelect;
type Reader = Pick<Database, 'select'>;
const LINK_SECONDS = 5 * 60;

const notFound = () => new HttpError('not_found', 'This quotation does not exist');
async function getRow(db: Reader, id: unknown): Promise<Row> {
  const [row] = await db
    .select()
    .from(quotations)
    .where(eq(quotations.id, String(id)));
  if (!row) throw notFound();
  return row;
}
async function getDraft(db: Reader, id: unknown, seenAt: string): Promise<Row> {
  const row = await getRow(db, id);
  if (row.status !== 'draft') {
    throw new HttpError('conflict', 'An issued quotation cannot be changed', { id: 'issued' });
  }
  requireSeen(row.updatedAt, seenAt);
  return row;
}
const itemsOf = (db: Reader, id: string) =>
  db
    .select()
    .from(quotationItems)
    .where(eq(quotationItems.quotationId, id))
    .orderBy(asc(quotationItems.position));
const readForm = async (db: Reader, row: Row) => toForm(row, await itemsOf(db, row.id));
/** What the form shows. The numbers become text again, without any rounding. */
function toForm(row: Row, items: (typeof quotationItems.$inferSelect)[]): QuotationForm {
  return {
    language: row.language,
    customerCompany: row.customerCompany,
    customerContact: row.customerContact,
    customerPhone: row.customerPhone,
    customerEmail: row.customerEmail,
    customerAddress: row.customerAddress,
    currency: QUOTE_CURRENCIES.find((known) => known === row.currency) ?? 'EGP',
    discount: toDecimal(row.discountBp, 2),
    tax: toDecimal(row.taxBp, 2),
    validUntil: row.validUntil,
    leadTime: row.leadTime,
    paymentTerms: row.paymentTerms,
    conditions: row.conditions,
    items: items.map((item) => ({
      description: item.description,
      partNumber: item.partNumber ?? '',
      quantity: toDecimal(item.quantityMilli, 3),
      unitPrice: toDecimal(item.unitPriceMinor, 2),
    })),
  };
}
/** Stores the fields of a draft with its items and totals. The totals never come from outside. */
async function writeDraft(
  tx: Pick<Database, 'update' | 'insert' | 'delete'>,
  row: Row,
  { items, discount, tax, ...fields }: QuotationInput,
): Promise<void> {
  const { lines, ...totals } = totalsOf({ items, discount, tax });
  await tx
    .update(quotations)
    .set({
      ...fields,
      ...totals,
      discountBp: discount,
      taxBp: tax,
      updatedAt: nextVersion(row.updatedAt),
    })
    .where(eq(quotations.id, row.id));
  await tx.delete(quotationItems).where(eq(quotationItems.quotationId, row.id));
  if (!items.length) return;
  await tx.insert(quotationItems).values(
    items.map((item, position) => ({
      id: ulid(),
      quotationId: row.id,
      position,
      description: item.description,
      partNumber: item.partNumber || null,
      quantityMilli: item.quantity,
      unitPriceMinor: item.unitPrice,
      lineTotalMinor: lines[position] ?? 0,
    })),
  );
}

export function quotationRoutes({
  db,
  store,
  library,
  printer,
  mailer,
  originOf,
}: ModuleContext): Route[] {
  const about = (row: Row) => ({
    summary: row.reference,
    entityType: 'quotations',
    entityId: row.id,
  });

  async function readCompany(tx: Reader, language: 'ar' | 'en') {
    const [company] = await tx.select().from(companySettings);
    if (!company) throw new Error('The company settings are missing. Run "pnpm db seed"');
    const document: QuotationDocument['company'] = {
      name: company.name,
      phone: company.phone ?? company.whatsapp,
      email: company.salesEmail ?? company.email,
      website: company.website,
      address: language === 'ar' ? company.addressAr : company.addressEn,
    };
    return { company, document };
  }
  async function toDocument(
    tx: Reader,
    row: Row,
    input: QuotationInput,
    issueDate: string | null,
  ): Promise<QuotationDocument> {
    return {
      reference: row.reference,
      issueDate,
      quotation: input,
      totals: totalsOf(input),
      company: (await readCompany(tx, input.language)).document,
    };
  }
  async function present(id: string): Promise<Quotation> {
    const before = alias(quotations, 'before');
    // Together, so that a save in between cannot mix two versions
    const [rows, items, history, origins] = await db.batch([
      db.select().from(quotations).where(eq(quotations.id, id)),
      itemsOf(db, id),
      db
        .select({ entry: quotationStatusHistory, actorName: adminUsers.name })
        .from(quotationStatusHistory)
        .leftJoin(adminUsers, eq(adminUsers.id, quotationStatusHistory.changedBy))
        .where(eq(quotationStatusHistory.quotationId, id))
        .orderBy(asc(quotationStatusHistory.createdAt), asc(quotationStatusHistory.id)),
      db
        .select({ id: before.id, reference: before.reference })
        .from(quotations)
        .innerJoin(before, eq(before.id, quotations.revisionOf))
        .where(eq(quotations.id, id)),
    ]);
    const [row] = rows;
    if (!row) throw notFound();
    const { subtotalMinor, discountMinor, taxMinor, totalMinor } = row;
    return {
      id: row.id,
      reference: row.reference,
      status: row.status,
      updatedAt: row.updatedAt.toISOString(),
      issueDate: row.issueDate,
      inquiryId: row.inquiryId,
      revisionOf: origins[0] ?? null,
      values: toForm(row, items),
      totals: { subtotalMinor, discountMinor, taxMinor, totalMinor },
      history: history.map(({ entry, actorName }) => ({
        id: entry.id,
        from: entry.fromStatus,
        to: entry.toStatus,
        actorName,
        note: entry.note,
        createdAt: entry.createdAt.toISOString(),
      })),
    };
  }
  /** Adds an empty or copied draft with a number of its own. */
  async function create(
    tx: Pick<Database, 'insert'>,
    origin: AuditOrigin,
    values: Pick<Row, 'language' | 'customerCompany' | 'currency'> & Partial<Row>,
  ): Promise<Row> {
    const [row] = await tx
      .insert(quotations)
      .values({
        ...values,
        id: ulid(),
        reference: await nextReference(tx, 'quotation'),
        createdBy: origin.actorId,
      })
      .returning();
    if (!row) throw new Error('The quotation was not stored');
    await tx
      .insert(quotationStatusHistory)
      .values({ id: ulid(), quotationId: row.id, toStatus: 'draft', changedBy: origin.actorId });
    await auditEntry(tx, origin, { action: 'quotation.created', ...about(row) });
    return row;
  }

  /** Prints an issued quotation once and keeps the file. Everyone then gets the same one. */
  async function storePdf(row: Row, actorId: string): Promise<typeof mediaAssets.$inferSelect> {
    if (!printer) throw new HttpError('unavailable', 'This server cannot make PDF files');
    const bytes = await printer.print(
      drawQuotation(row.issuedSnapshot as unknown as QuotationDocument),
    );
    const id = ulid();
    const prepared = prepareOriginal(bytes, newBase('quotations', id), {
      filename: `${row.reference}.pdf`,
      contentType: 'application/pdf',
    });
    return library.save('private', prepared, () =>
      db.transaction(async (tx) => {
        const [file] = await tx
          .insert(mediaAssets)
          .values({
            ...prepared.columns,
            id,
            visibility: 'private',
            originalFilename: `${row.reference}.pdf`,
            processingStatus: 'ready',
            uploadedBy: actorId,
          })
          .returning();
        const [updated] = await tx
          .update(quotations)
          .set({ pdfMediaId: id, updatedAt: sql`${quotations.updatedAt}` as never })
          .where(and(eq(quotations.id, row.id), isNull(quotations.pdfMediaId)))
          .returning({ id: quotations.id });
        // Someone else was faster. Their file stays, this one goes
        if (!file || !updated) throw new HttpError('conflict', 'The file was made just now');
        return file;
      }),
    );
  }
  async function findPdf(id: string) {
    const [found] = await db
      .select({ file: mediaAssets })
      .from(quotations)
      .innerJoin(mediaAssets, eq(mediaAssets.id, quotations.pdfMediaId))
      .where(eq(quotations.id, id));
    return found?.file ?? null;
  }

  async function getIssued(id: unknown): Promise<Row> {
    const row = await getRow(db, id);
    if (!row.issuedSnapshot) {
      throw new HttpError('conflict', 'Issue the quotation first', { id: 'draft' });
    }
    return row;
  }
  async function getPdf(row: Row, actorId: string) {
    const known = await findPdf(row.id);
    if (known) return known;
    return storePdf(row, actorId).catch(async (error: unknown) => {
      const other = await findPdf(row.id);
      if (other) return other;
      throw error;
    });
  }

  return [
    route('quotations.manage', 'get', '/quotations', async ({ req }) => {
      const { q, status, page } = quotationQuerySchema.parse(req.query);
      const pattern = searchPattern(q);
      const columns = [
        quotations.reference,
        quotations.customerCompany,
        quotations.customerContact,
      ];
      const where = and(
        status ? eq(quotations.status, status) : undefined,
        q ? or(...columns.map((column) => sql`${like(column, pattern)} escape '\\'`)) : undefined,
      );
      const [rows, totals] = await db.batch([
        db
          .select()
          .from(quotations)
          .where(where)
          .orderBy(desc(quotations.createdAt), desc(quotations.id))
          .limit(QUOTATION_PAGE_SIZE)
          .offset((page - 1) * QUOTATION_PAGE_SIZE),
        db.select({ total: count() }).from(quotations).where(where),
      ]);
      return {
        quotations: rows.map((row) => ({
          id: row.id,
          reference: row.reference,
          customerCompany: row.customerCompany,
          currency: row.currency,
          totalMinor: row.totalMinor,
          issueDate: row.issueDate,
          status: row.status,
          createdAt: row.createdAt.toISOString(),
        })),
        total: totals[0]?.total ?? 0,
      };
    }),

    /** Starts with the defaults from the settings, and the customer of the request. */
    route('quotations.manage', 'post', '/quotations', async ({ req, res, user }) => {
      const { inquiryId } = createQuotationSchema.parse(req.body);
      const origin = originOf(req, user.id);
      const id = await db.transaction(async (tx) => {
        const inquiry = inquiryId ? await getInquiry(tx, inquiryId) : null;
        const language = inquiry?.language ?? 'ar';
        const { company } = await readCompany(tx, language);
        const days = readValidity(company.quoteValidity);
        const row = await create(tx, origin, {
          language,
          inquiryId: inquiry?.id ?? null,
          customerCompany: inquiry?.company ?? '',
          customerContact: inquiry?.contactName || null,
          // Without a country code we would have to guess. The request still shows the number
          customerPhone: inquiry?.phone?.startsWith('+') ? inquiry.phone : null,
          customerEmail: inquiry?.email ?? null,
          currency: company.quoteCurrency,
          taxBp: company.quoteTaxBp,
          validUntil:
            days === null ? null : todayInCairo(new Date(Date.now() + days * 24 * 60 * 60_000)),
          paymentTerms: company.quotePaymentTerms,
          conditions: company.quoteConditions,
        });
        if (inquiry && inquiry.status === 'new') {
          await setInquiryStatus(tx, inquiry, 'in_progress', origin);
        }
        return row.id;
      });
      res.status(201);
      return present(id);
    }),

    route('quotations.manage', 'get', '/quotations/:id', ({ req }) =>
      present(String(req.params.id)),
    ),

    route('quotations.manage', 'put', '/quotations/:id', async ({ req, user }) => {
      const { seenAt } = z.object({ seenAt: seenAtSchema }).parse(req.body);
      const input = quotationInputSchema.parse(req.body);
      const id = String(req.params.id);
      await db.transaction(async (tx) => {
        const row = await getDraft(tx, id, seenAt);
        await writeDraft(tx, row, input);
        await auditEntry(tx, originOf(req, user.id), {
          action: 'quotation.updated',
          ...about(row),
        });
      });
      return present(id);
    }),

    route('quotations.manage', 'delete', '/quotations/:id', async ({ req, user }) => {
      await db.transaction(async (tx) => {
        const row = await getRow(tx, req.params.id);
        if (row.status !== 'draft') {
          throw new HttpError('conflict', 'An issued quotation cannot be deleted', {
            id: 'issued',
          });
        }
        await tx.delete(quotations).where(eq(quotations.id, row.id));
        await auditEntry(tx, originOf(req, user.id), {
          action: 'quotation.deleted',
          ...about(row),
        });
      });
    }),

    /** A new draft with the same content. The old one stays as it is. */
    route('quotations.manage', 'post', '/quotations/:id/duplicate', async ({ req, res, user }) => {
      const id = await db.transaction(async (tx) => {
        const row = await getRow(tx, req.params.id);
        const input = quotationInputSchema.safeParse(await readForm(tx, row));
        const copy = await create(tx, originOf(req, user.id), {
          language: row.language,
          customerCompany: row.customerCompany,
          customerContact: row.customerContact,
          customerPhone: row.customerPhone,
          customerEmail: row.customerEmail,
          customerAddress: row.customerAddress,
          currency: row.currency,
          discountBp: row.discountBp,
          taxBp: row.taxBp,
          leadTime: row.leadTime,
          paymentTerms: row.paymentTerms,
          conditions: row.conditions,
          inquiryId: row.inquiryId,
          revisionOf: row.status === 'draft' ? null : row.id,
        });
        // The date of the old offer has probably passed, so a person sets the new one
        if (input.success) await writeDraft(tx, copy, { ...input.data, validUntil: null });
        return copy.id;
      });
      res.status(201);
      return present(id);
    }),

    /** The paper on the screen: a draft as it is being typed, or an issued one from its copy. */
    route('quotations.manage', 'post', '/quotations/:id/preview', async ({ req }) => {
      const row = await getRow(db, req.params.id);
      if (row.issuedSnapshot) {
        return { html: drawQuotation(row.issuedSnapshot as unknown as QuotationDocument) };
      }
      const input = quotationInputSchema.parse(req.body);
      return { html: drawQuotation(await toDocument(db, row, input, null)) };
    }),

    route('quotations.manage', 'post', '/quotations/:id/issue', async ({ req, user }) => {
      const { seenAt } = issueQuotationSchema.parse(req.body);
      const id = String(req.params.id);
      const origin = originOf(req, user.id);
      await db.transaction(async (tx) => {
        const row = await getDraft(tx, id, seenAt);
        const input = quotationInputSchema.parse(await readForm(tx, row));
        const issueDate = todayInCairo();
        if (!input.items.length) {
          throw new HttpError('validation_failed', 'Add an item first', { items: 'no_items' });
        }
        if (input.validUntil && input.validUntil < issueDate) {
          throw new HttpError('validation_failed', 'The offer has already ended', {
            validUntil: 'date_passed',
          });
        }
        const document = await toDocument(tx, row, input, issueDate);
        await tx
          .update(quotations)
          .set({
            status: 'issued',
            issueDate,
            issuedSnapshot: document,
            updatedAt: nextVersion(row.updatedAt),
          })
          .where(eq(quotations.id, id));
        await tx.insert(quotationStatusHistory).values({
          id: ulid(),
          quotationId: id,
          fromStatus: 'draft',
          toStatus: 'issued',
          changedBy: user.id,
        });
        await auditEntry(tx, origin, { action: 'quotation.issued', ...about(row) });
        if (row.inquiryId) {
          const inquiry = await getInquiry(tx, row.inquiryId);
          if (inquiry.status === 'new' || inquiry.status === 'in_progress') {
            await setInquiryStatus(tx, inquiry, 'quoted', origin);
          }
        }
      });
      return present(id);
    }),

    route('quotations.manage', 'patch', '/quotations/:id/status', async ({ req, user }) => {
      const { status, current, note } = quotationStatusSchema.parse(req.body);
      const id = String(req.params.id);
      await db.transaction(async (tx) => {
        const row = await getRow(tx, id);
        if (row.status !== current || !NEXT_QUOTATION_STATUSES[current].includes(status)) {
          throw new HttpError('conflict', 'This status cannot follow the current one');
        }
        await tx
          .update(quotations)
          .set({ status, updatedAt: nextVersion(row.updatedAt) })
          .where(eq(quotations.id, id));
        await tx.insert(quotationStatusHistory).values({
          id: ulid(),
          quotationId: id,
          fromStatus: current,
          toStatus: status,
          changedBy: user.id,
          note: note || null,
        });
        await auditEntry(tx, originOf(req, user.id), {
          action: 'quotation.status',
          ...about(row),
          changes: { status: { from: current, to: status } },
        });
      });
      return present(id);
    }),

    /** The email as the customer gets it, before anything is sent. */
    route('quotations.manage', 'post', '/quotations/:id/email/preview', async ({ req }) => {
      const { message } = previewEmailSchema.parse(req.body);
      const row = await getIssued(req.params.id);
      const { subject, html } = await mailer.compose({
        template: 'quotation',
        language: row.language,
        entityId: row.id,
        message: message || undefined,
        withFiles: false,
      });
      return {
        subject,
        html,
        attachment: `${row.reference}.pdf`,
        message: quotationMessage(row.issuedSnapshot as unknown as QuotationDocument),
      };
    }),

    /** Sends the quotation with its PDF attached. The status changes when it has really left. */
    route('quotations.manage', 'post', '/quotations/:id/email', async ({ req, res, user }) => {
      const { key, to, message } = sendQuotationSchema.parse(req.body);
      if (!mailer.isReady) throw new HttpError('unavailable', 'Sending emails is not set up');
      const row = await getIssued(req.params.id);
      if (row.status !== 'issued' && row.status !== 'sent') {
        throw new HttpError('conflict', 'This offer has ended', { id: 'ended' });
      }
      // Made now, so that a problem shows up here and not later in the queue
      await getPdf(row, user.id);
      await db.transaction(async (tx) => {
        const isNew = await mailer.queue(tx, {
          key: `quotation:${row.id}:${key}`,
          template: 'quotation',
          language: row.language,
          recipient: to,
          subject: row.reference,
          entity: { type: 'quotations', id: row.id },
          message: message || undefined,
          sentBy: user.id,
        });
        if (!isNew) return;
        await auditEntry(tx, originOf(req, user.id), { action: 'email.queued', ...about(row) });
      });
      mailer.kick();
      res.status(202);
      return { isQueued: true };
    }),

    route('quotations.manage', 'post', '/quotations/:id/pdf', async ({ req, user }) => {
      const row = await getIssued(req.params.id);
      const file = await getPdf(row, user.id);
      const url = await store.signedUrl(file.objectKey, {
        seconds: LINK_SECONDS,
        filename: file.originalFilename,
      });
      await auditEntry(db, originOf(req, user.id), { action: 'document.opened', ...about(row) });
      return { url, expiresInSeconds: LINK_SECONDS };
    }),
  ];
}
