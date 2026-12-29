import { auditLogs, type Database } from '@prime/database';
import type { AuditAction } from '@prime/shared';

export type AuditOrigin = { actorId: string | null; ipHash?: string; requestId?: string };
type Entry = {
  action: AuditAction;
  /** A name or address that a person recognises. */
  summary: string;
  entityType?: string;
  entityId?: string;
  changes?: Record<string, unknown>;
};

/** Belongs in the same batch or transaction as the change, so neither exists without the other. */
export const auditEntry = (db: Pick<Database, 'insert'>, origin: AuditOrigin, entry: Entry) =>
  db.insert(auditLogs).values({ ...origin, ...entry });
