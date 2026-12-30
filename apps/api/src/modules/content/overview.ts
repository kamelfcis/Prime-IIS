import {
  adminUsers,
  auditLogs,
  inquiries,
  mediaAssets,
  productCategories,
  profileRequests,
  quotations,
  services,
} from '@prime/database';
import type { Overview, Permission } from '@prime/shared';
import { and, count, desc, eq, inArray, isNull, sql, sum } from 'drizzle-orm';
import { route, type Route } from '../../http/routes';
import type { ModuleContext } from '../index';
import { notDeleted } from '../media/library';

const ACTIVITY_LENGTH = 8;

/** The numbers of the first screen. Each user gets only what their role may see. */
export const overviewRoutes = ({ db, website }: ModuleContext): Route[] => [
  route('account', 'get', '/overview', async ({ user }): Promise<Overview> => {
    const may = (permission: Permission) =>
      !user.mustChangePassword && user.permissions.includes(permission);
    const only = async <T>(permission: Permission, read: () => Promise<T>): Promise<T | null> =>
      may(permission) ? read() : null;
    const matching = (condition: ReturnType<typeof eq>) =>
      sql<number>`count(case when ${condition} then 1 end)`.mapWith(Number);
    const listOf = async (table: typeof services | typeof productCategories) => {
      const [row] = await db
        .select({ total: count(), published: matching(eq(table.status, 'published')) })
        .from(table)
        .where(isNull(table.deletedAt));
      return row ?? { total: 0, published: 0 };
    };

    const [
      requests,
      waiting,
      quotes,
      serviceCounts,
      categoryCounts,
      pictures,
      siteStatus,
      activity,
    ] = await Promise.all([
      only('inquiries.manage', async () => {
        const [row] = await db
          .select({ total: count(), new: matching(eq(inquiries.status, 'new')) })
          .from(inquiries);
        return row ?? { total: 0, new: 0 };
      }),
      only('profiles.approve', async () => {
        const [row] = await db
          .select({ pending: count() })
          .from(profileRequests)
          .where(eq(profileRequests.status, 'pending'));
        return row ?? { pending: 0 };
      }),
      only('quotations.manage', async () => {
        const [row] = await db
          .select({
            total: count(),
            open: matching(inArray(quotations.status, ['issued', 'sent']) as ReturnType<typeof eq>),
            accepted: matching(eq(quotations.status, 'accepted')),
          })
          .from(quotations);
        return row ?? { total: 0, open: 0, accepted: 0 };
      }),
      only('content.edit', () => listOf(services)),
      only('content.edit', () => listOf(productCategories)),
      only('media.manage', async () => {
        const [row] = await db
          .select({ total: count(), bytes: sum(mediaAssets.sizeBytes).mapWith(Number) })
          .from(mediaAssets)
          .where(and(eq(mediaAssets.visibility, 'public'), notDeleted));
        return { total: row?.total ?? 0, bytes: row?.bytes ?? 0 };
      }),
      only('content.publish', async () => {
        const { active, hasChanges } = await website.status();
        return { active, hasChanges };
      }),
      only('audit.read', async () => {
        const rows = await db
          .select({ row: auditLogs, actorName: adminUsers.name })
          .from(auditLogs)
          .leftJoin(adminUsers, eq(adminUsers.id, auditLogs.actorId))
          .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
          .limit(ACTIVITY_LENGTH);
        return rows.map(({ row, actorName }) => ({
          id: row.id,
          action: row.action,
          actorName,
          summary: row.summary,
          createdAt: row.createdAt.toISOString(),
        }));
      }),
    ]);
    return {
      requests,
      profileRequests: waiting,
      quotations: quotes,
      services: serviceCounts,
      categories: categoryCounts,
      pictures,
      website: siteStatus,
      activity,
    };
  }),
];
