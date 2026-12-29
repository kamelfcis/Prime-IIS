import { adminUsers, auditLogs, type Database } from '@prime/database';
import { auditQuerySchema, type AuditPage } from '@prime/shared';
import { and, desc, eq, lt } from 'drizzle-orm';
import { route, type Route } from '../../http/routes';

export function auditRoutes({ db }: { db: Database }): Route[] {
  return [
    route('audit.read', 'get', '/audit', async ({ req }): Promise<AuditPage> => {
      const { before, limit, action } = auditQuerySchema.parse(req.query);
      const rows = await db
        .select({
          id: auditLogs.id,
          action: auditLogs.action,
          actorName: adminUsers.name,
          summary: auditLogs.summary,
          changes: auditLogs.changes,
          createdAt: auditLogs.createdAt,
        })
        .from(auditLogs)
        .leftJoin(adminUsers, eq(adminUsers.id, auditLogs.actorId))
        .where(
          and(
            before ? lt(auditLogs.id, before) : undefined,
            action ? eq(auditLogs.action, action) : undefined,
          ),
        )
        // Ids start with the time
        .orderBy(desc(auditLogs.id))
        .limit(limit + 1);
      const page = rows.slice(0, limit);
      return {
        entries: page.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
        next: rows.length > limit ? (page.at(-1)?.id ?? null) : null,
      };
    }),
  ];
}
