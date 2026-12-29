import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';
import { createdAt, deletedAt, id, notDeleted, oneOf, updatedAt } from './columns';
import { userRef } from './identity';

const VISIBILITIES = ['public', 'private'] as const;
const PROCESSING = ['pending', 'ready', 'failed'] as const;

export const mediaAssets = sqliteTable(
  'media_assets',
  {
    id: id(),
    objectKey: text('object_key').notNull().unique(),
    thumbKey: text('thumb_key'),
    visibility: text('visibility', { enum: VISIBILITIES }).notNull(),
    originalFilename: text('original_filename').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    width: integer('width'),
    height: integer('height'),
    sha256: text('sha256').notNull(),
    altEn: text('alt_en').notNull().default(''),
    altAr: text('alt_ar').notNull().default(''),
    processingStatus: text('processing_status', { enum: PROCESSING }).notNull().default('pending'),
    uploadedBy: userRef('uploaded_by'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [
    // The same file is stored once
    uniqueIndex('ux_media_checksum').on(t.sha256, t.visibility).where(notDeleted(t.deletedAt)),
    oneOf('ck_media_visibility', t.visibility, VISIBILITIES),
    oneOf('ck_media_processing', t.processingStatus, PROCESSING),
    check('ck_media_size', sql`${t.sizeBytes} > 0`),
  ],
);
export const mediaRef = (name: string) =>
  text(name).references(() => mediaAssets.id, { onDelete: 'restrict' });

/** Where each picture is used. A used picture cannot be deleted. */
export const mediaUsages = sqliteTable(
  'media_usages',
  {
    mediaId: mediaRef('media_id').notNull(),
    /** The name of the table that uses it, such as "services". */
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    field: text('field').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.mediaId, t.entityType, t.entityId, t.field] }),
    index('ix_usage_entity').on(t.entityType, t.entityId),
  ],
);
