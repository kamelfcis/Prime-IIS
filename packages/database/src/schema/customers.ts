import {
  INQUIRY_NEEDS,
  INQUIRY_STATUSES,
  LANGUAGES,
  PROFILE_REQUEST_STATUSES,
  PROFILE_VERSION_STATUSES,
  TEMPLATE_IDS,
} from '@prime/shared';
import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
  unique,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';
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
import { userRef } from './identity';
import { mediaAssets, mediaRef } from './media';

export const inquiries = sqliteTable(
  'inquiries',
  {
    id: id(),
    reference: text('reference').notNull().unique(),
    need: text('need', { enum: INQUIRY_NEEDS }).notNull(),
    company: text('company').notNull(),
    contactName: text('contact_name').notNull(),
    phone: text('phone'),
    email: text('email'),
    message: text('message').notNull(),
    language: text('language', { enum: LANGUAGES }).notNull(),
    sourceTemplate: text('source_template', { enum: TEMPLATE_IDS }),
    status: text('status', { enum: INQUIRY_STATUSES }).notNull().default('new'),
    assignedTo: userRef('assigned_to'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('ix_inquiries_status').on(t.status, t.createdAt),
    oneOf('ck_inquiries_need', t.need, INQUIRY_NEEDS),
    oneOf('ck_inquiries_language', t.language, LANGUAGES),
    oneOf('ck_inquiries_template', t.sourceTemplate, TEMPLATE_IDS),
    oneOf('ck_inquiries_status', t.status, INQUIRY_STATUSES),
    check('ck_inquiries_contact', sql`${t.phone} is not null or ${t.email} is not null`),
  ],
);

export const inquiryNotes = sqliteTable(
  'inquiry_notes',
  {
    id: id(),
    inquiryId: text('inquiry_id')
      .notNull()
      .references(() => inquiries.id, { onDelete: 'cascade' }),
    authorId: userRef('author_id'),
    body: text('body').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('ix_notes_inquiry').on(t.inquiryId, t.createdAt)],
);

export const profileVersions = sqliteTable(
  'profile_versions',
  {
    id: id(),
    language: text('language', { enum: LANGUAGES }).notNull(),
    version: integer('version').notNull(),
    content: json<JsonObject>('content').notNull(),
    pdfMediaId: mediaRef('pdf_media_id'),
    status: text('status', { enum: PROFILE_VERSION_STATUSES }).notNull().default('draft'),
    isActive: flag('is_active').notNull().default(false),
    createdBy: userRef('created_by'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('ux_profile_version').on(t.language, t.version),
    // One active document per language
    uniqueIndex('ux_profile_active')
      .on(t.language)
      .where(sql`${t.isActive} = 1`),
    oneOf('ck_profile_language', t.language, LANGUAGES),
    oneOf('ck_profile_status', t.status, PROFILE_VERSION_STATUSES),
    isJson('ck_profile_content', t.content),
    isFlag('ck_profile_flag', t.isActive),
    check(
      'ck_profile_active',
      sql`${t.isActive} = 0 or (${t.status} = 'approved' and ${t.pdfMediaId} is not null)`,
    ),
  ],
);

export const profileRequests = sqliteTable(
  'profile_requests',
  {
    id: id(),
    email: text('email').notNull(),
    company: text('company'),
    contactName: text('contact_name'),
    language: text('language', { enum: LANGUAGES }).notNull(),
    status: text('status', { enum: PROFILE_REQUEST_STATUSES }).notNull().default('pending'),
    decidedBy: userRef('decided_by'),
    decidedAt: time('decided_at'),
    decisionNote: text('decision_note'),
    profileVersionId: text('profile_version_id').references(() => profileVersions.id, {
      onDelete: 'restrict',
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('ix_profile_requests').on(t.status, t.createdAt),
    oneOf('ck_requests_language', t.language, LANGUAGES),
    oneOf('ck_requests_status', t.status, PROFILE_REQUEST_STATUSES),
    check(
      'ck_requests_document',
      sql`${t.status} <> 'approved' or ${t.profileVersionId} is not null`,
    ),
  ],
);

/** Expiring links to private documents. Only the hash of each token is stored. */
export const documentLinks = sqliteTable(
  'document_links',
  {
    tokenHash: text('token_hash').primaryKey(),
    mediaId: text('media_id')
      .notNull()
      .references(() => mediaAssets.id, { onDelete: 'cascade' }),
    profileRequestId: text('profile_request_id').references(() => profileRequests.id, {
      onDelete: 'cascade',
    }),
    expiresAt: time('expires_at').notNull(),
    maxDownloads: integer('max_downloads').notNull().default(5),
    downloads: integer('downloads').notNull().default(0),
    revokedAt: time('revoked_at'),
    createdAt: createdAt(),
  },
  (t) => [
    index('ix_links_request').on(t.profileRequestId),
    check('ck_links_downloads', sql`${t.downloads} between 0 and ${t.maxDownloads}`),
  ],
);
