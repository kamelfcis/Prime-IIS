import { LANGUAGES, QUOTATION_STATUSES } from '@prime/shared';
import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  unique,
  type AnySQLiteColumn,
} from 'drizzle-orm/sqlite-core';
import {
  createdAt,
  id,
  isBasisPoints,
  isJson,
  json,
  oneOf,
  updatedAt,
  type JsonObject,
} from './columns';
import { inquiries } from './customers';
import { userRef } from './identity';
import { mediaRef } from './media';

/** The last number given out per kind and year. */
export const documentSequences = sqliteTable(
  'document_sequences',
  {
    kind: text('kind').notNull(),
    year: integer('year').notNull(),
    lastValue: integer('last_value').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.kind, t.year] })],
);

const amount = (name: string) => integer(name).notNull().default(0);

// Money is in whole minor units (piastres), rates in basis points, quantities in thousandths.
// Triggers in migration 0001 lock a quotation once it is issued.
export const quotations = sqliteTable(
  'quotations',
  {
    id: id(),
    reference: text('reference').notNull().unique(),
    inquiryId: text('inquiry_id').references(() => inquiries.id, { onDelete: 'set null' }),
    language: text('language', { enum: LANGUAGES }).notNull(),
    customerCompany: text('customer_company').notNull(),
    customerContact: text('customer_contact'),
    customerPhone: text('customer_phone'),
    customerEmail: text('customer_email'),
    customerAddress: text('customer_address'),
    currency: text('currency').notNull(),
    discountBp: amount('discount_bp'),
    taxBp: amount('tax_bp'),
    subtotalMinor: amount('subtotal_minor'),
    discountMinor: amount('discount_minor'),
    taxMinor: amount('tax_minor'),
    totalMinor: amount('total_minor'),
    /** Calendar dates in Cairo, as YYYY-MM-DD. */
    issueDate: text('issue_date'),
    validUntil: text('valid_until'),
    leadTime: text('lead_time'),
    paymentTerms: text('payment_terms'),
    conditions: text('conditions'),
    status: text('status', { enum: QUOTATION_STATUSES }).notNull().default('draft'),
    issuedSnapshot: json<JsonObject>('issued_snapshot'),
    pdfMediaId: mediaRef('pdf_media_id'),
    revisionOf: text('revision_of').references((): AnySQLiteColumn => quotations.id, {
      onDelete: 'restrict',
    }),
    createdBy: userRef('created_by'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('ix_quotes_status').on(t.status, t.createdAt),
    index('ix_quotes_inquiry').on(t.inquiryId),
    oneOf('ck_quotes_language', t.language, LANGUAGES),
    oneOf('ck_quotes_status', t.status, QUOTATION_STATUSES),
    check('ck_quotes_currency', sql`length(${t.currency}) = 3`),
    isBasisPoints('ck_quotes_discount', t.discountBp),
    isBasisPoints('ck_quotes_tax', t.taxBp),
    check(
      'ck_quotes_total',
      sql`${t.totalMinor} = ${t.subtotalMinor} - ${t.discountMinor} + ${t.taxMinor}`,
    ),
    isJson('ck_quotes_snapshot', t.issuedSnapshot),
    check(
      'ck_quotes_issued',
      sql`${t.status} in ('draft', 'cancelled') or ${t.issuedSnapshot} is not null`,
    ),
  ],
);

export const quotationItems = sqliteTable(
  'quotation_items',
  {
    id: id(),
    quotationId: text('quotation_id')
      .notNull()
      .references(() => quotations.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    description: text('description').notNull(),
    partNumber: text('part_number'),
    quantityMilli: integer('quantity_milli').notNull(),
    unitPriceMinor: integer('unit_price_minor').notNull(),
    lineTotalMinor: integer('line_total_minor').notNull(),
  },
  (t) => [
    unique('ux_items_position').on(t.quotationId, t.position),
    check('ck_items_quantity', sql`${t.quantityMilli} > 0`),
    check('ck_items_price', sql`${t.unitPriceMinor} >= 0`),
    check('ck_items_total', sql`${t.lineTotalMinor} >= 0`),
  ],
);

export const quotationStatusHistory = sqliteTable(
  'quotation_status_history',
  {
    id: id(),
    quotationId: text('quotation_id')
      .notNull()
      .references(() => quotations.id, { onDelete: 'cascade' }),
    fromStatus: text('from_status', { enum: QUOTATION_STATUSES }),
    toStatus: text('to_status', { enum: QUOTATION_STATUSES }).notNull(),
    changedBy: userRef('changed_by'),
    note: text('note'),
    createdAt: createdAt(),
  },
  (t) => [index('ix_quote_history').on(t.quotationId, t.createdAt)],
);
