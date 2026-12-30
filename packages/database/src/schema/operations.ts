import { LANGUAGES } from '@prime/shared';
import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { createdAt, id, isJson, json, oneOf, time, updatedAt, type JsonObject } from './columns';
import { userRef } from './identity';

const EMAIL_STATUSES = ['queued', 'sending', 'sent', 'delivered', 'bounced', 'failed'] as const;

/** Every email: the queue and the delivery log in one. */
export const emailMessages = sqliteTable(
  'email_messages',
  {
    id: id(),
    /** The same key is never sent twice. */
    idempotencyKey: text('idempotency_key').notNull().unique(),
    templateKey: text('template_key').notNull(),
    language: text('language', { enum: LANGUAGES }).notNull(),
    recipient: text('recipient').notNull(),
    subject: text('subject').notNull(),
    /** What a person wrote, and who sent it. The rest is read again when it is sent. */
    payload: json<JsonObject>('payload'),
    entityType: text('entity_type'),
    entityId: text('entity_id'),
    status: text('status', { enum: EMAIL_STATUSES }).notNull().default('queued'),
    attempts: integer('attempts').notNull().default(0),
    nextAttemptAt: time('next_attempt_at'),
    providerId: text('provider_id'),
    lastError: text('last_error'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('ix_email_queue').on(t.status, t.nextAttemptAt),
    index('ix_email_entity').on(t.entityType, t.entityId),
    oneOf('ck_email_language', t.language, LANGUAGES),
    oneOf('ck_email_status', t.status, EMAIL_STATUSES),
  ],
);

/** Append-only. Triggers in migration 0001 refuse changes and deletions. */
export const auditLogs = sqliteTable(
  'audit_logs',
  {
    id: id(),
    actorId: userRef('actor_id'),
    action: text('action').notNull(),
    entityType: text('entity_type'),
    entityId: text('entity_id'),
    summary: text('summary').notNull(),
    changes: json<JsonObject>('changes'),
    ipHash: text('ip_hash'),
    requestId: text('request_id'),
    createdAt: createdAt(),
  },
  (t) => [
    index('ix_audit_time').on(t.createdAt),
    index('ix_audit_entity').on(t.entityType, t.entityId),
    index('ix_audit_actor').on(t.actorId),
    isJson('ck_audit_changes', t.changes),
  ],
);
