import { randomBytes } from 'node:crypto';
import {
  adminUsers,
  companySettings,
  documentLinks,
  mediaAssets,
  profileRequests,
  profileVersions,
  type Database,
} from '@prime/database';
import {
  decideRequestSchema,
  documentPath,
  newProfileRequestSchema,
  PROFILE_LINK_DAYS,
  PROFILE_REQUEST_PAGE_SIZE,
  profileRequestQuerySchema,
  type ProfileRequest,
} from '@prime/shared';
import { and, count, desc, eq, gt, inArray, isNull, like, or, sql } from 'drizzle-orm';
import { ulid } from 'ulid';
import { HttpError } from '../../http/errors';
import { createLimiter } from '../../http/limiter';
import { route, type Route } from '../../http/routes';
import { auditEntry } from '../audit/write';
import type { ModuleContext } from '../index';
import { searchPattern } from '../references';

type Reader = Pick<Database, 'select'>;
type Row = typeof profileRequests.$inferSelect;
const DAY_MS = 24 * 60 * 60_000;
const MAX_DOWNLOADS = 10;
const LINK_SECONDS = 5 * 60;

export const about = (row: Pick<Row, 'id' | 'email'>) => ({
  summary: row.email,
  entityType: 'profile_requests',
  entityId: row.id,
});

/**
 * Makes a new key to the document of an approved request. Older keys stop working. Only the hash is
 * stored, so nobody who reads the database can open the document. An email gives its own key, so
 * that sending it again keeps the link that may already have arrived.
 */
export async function issueLink(
  tx: Pick<Database, 'select' | 'insert' | 'update'>,
  hash: (value: string) => string,
  request: Row,
  token = randomBytes(24).toString('base64url'),
): Promise<string> {
  const [found] = await tx
    .select({ mediaId: profileVersions.pdfMediaId })
    .from(profileVersions)
    .where(eq(profileVersions.id, request.profileVersionId ?? ''));
  if (request.status !== 'approved' || !found?.mediaId) {
    throw new HttpError('conflict', 'Approve the request first');
  }
  await tx
    .update(documentLinks)
    .set({ revokedAt: new Date() })
    .where(and(eq(documentLinks.profileRequestId, request.id), isNull(documentLinks.revokedAt)));
  const expiresAt = new Date(Date.now() + PROFILE_LINK_DAYS * DAY_MS);
  await tx
    .insert(documentLinks)
    .values({
      tokenHash: hash(token),
      mediaId: found.mediaId,
      profileRequestId: request.id,
      expiresAt,
      maxDownloads: MAX_DOWNLOADS,
    })
    .onConflictDoUpdate({ target: documentLinks.tokenHash, set: { expiresAt, revokedAt: null } });
  const [company] = await tx.select({ website: companySettings.website }).from(companySettings);
  const website = (company?.website ?? 'https://www.primeiis.com').replace(/\/$/, '');
  return `${website}${documentPath(token)}`;
}

export function profileRequestRoutes({
  db,
  store,
  hash,
  mailer,
  ipHashOf,
  originOf,
}: ModuleContext): Route[] {
  const limit = createLimiter({ max: 5, windowMs: 10 * 60_000 });
  const limitOpening = createLimiter({ max: 30, windowMs: 10 * 60_000 });

  async function getRow(tx: Reader, id: unknown): Promise<Row> {
    const [row] = await tx
      .select()
      .from(profileRequests)
      .where(eq(profileRequests.id, String(id)));
    if (!row) throw new HttpError('not_found', 'This request does not exist');
    return row;
  }
  async function present(tx: Reader, rows: Row[]): Promise<ProfileRequest[]> {
    if (!rows.length) return [];
    const ids = rows.map(({ id }) => id);
    const deciders = rows.flatMap(({ decidedBy }) => decidedBy ?? []);
    const [links, users] = await Promise.all([
      tx
        .select()
        .from(documentLinks)
        .where(inArray(documentLinks.profileRequestId, ids))
        .orderBy(desc(documentLinks.createdAt)),
      deciders.length
        ? tx.select().from(adminUsers).where(inArray(adminUsers.id, deciders))
        : Promise.resolve([]),
    ]);
    return rows.map((row) => {
      const mine = links.filter(({ profileRequestId }) => profileRequestId === row.id);
      const link = mine.find(({ revokedAt }) => !revokedAt) ?? mine[0];
      return {
        id: row.id,
        email: row.email,
        company: row.company || null,
        contactName: row.contactName || null,
        language: row.language,
        status: row.status,
        decidedBy: users.find(({ id }) => id === row.decidedBy)?.name ?? null,
        decidedAt: row.decidedAt?.toISOString() ?? null,
        note: row.decisionNote,
        link: link
          ? {
              expiresAt: link.expiresAt.toISOString(),
              downloads: link.downloads,
              maxDownloads: link.maxDownloads,
              isOpen:
                !link.revokedAt &&
                link.expiresAt > new Date() &&
                link.downloads < link.maxDownloads,
            }
          : null,
        createdAt: row.createdAt.toISOString(),
      };
    });
  }
  const presentOne = async (tx: Reader, id: string) => {
    const [request] = await present(tx, [await getRow(tx, id)]);
    return request as ProfileRequest;
  };

  return [
    /** Nothing is sent by itself: a person decides first. */
    route('public', 'post', '/profile-requests', async ({ req, res }) => {
      const { homepage, ...values } = newProfileRequestSchema.parse(req.body);
      limit(ipHashOf(req));
      res.status(201);
      if (homepage) return { reference: 'OK' };
      const [waiting] = await db
        .select({ id: profileRequests.id })
        .from(profileRequests)
        .where(and(eq(profileRequests.email, values.email), eq(profileRequests.status, 'pending')));
      // Asking twice changes nothing, and nobody learns that the address is known
      if (!waiting) {
        const id = ulid();
        await db.transaction(async (tx) => {
          await tx.insert(profileRequests).values({ ...values, id });
          await mailer.queueForTeam(tx, {
            key: `profile_request.new:${id}`,
            template: 'profile_request.new',
            subject: values.email,
            entity: { type: 'profile_requests', id },
          });
        });
        mailer.kick();
      }
      return { reference: 'OK' };
    }),

    route('profiles.approve', 'get', '/profile-requests', async ({ req }) => {
      const { q, status, page } = profileRequestQuerySchema.parse(req.query);
      const pattern = searchPattern(q);
      const columns = [profileRequests.email, profileRequests.company, profileRequests.contactName];
      const where = and(
        status ? eq(profileRequests.status, status) : undefined,
        q ? or(...columns.map((column) => sql`${like(column, pattern)} escape '\\'`)) : undefined,
      );
      const [rows, totals] = await db.batch([
        db
          .select()
          .from(profileRequests)
          .where(where)
          .orderBy(desc(profileRequests.createdAt), desc(profileRequests.id))
          .limit(PROFILE_REQUEST_PAGE_SIZE)
          .offset((page - 1) * PROFILE_REQUEST_PAGE_SIZE),
        db.select({ total: count() }).from(profileRequests).where(where),
      ]);
      return { requests: await present(db, rows), total: totals[0]?.total ?? 0 };
    }),

    route('profiles.approve', 'get', '/profile-requests/:id', ({ req }) =>
      presentOne(db, String(req.params.id)),
    ),

    route('profiles.approve', 'post', '/profile-requests/:id/approve', async ({ req, user }) => {
      const id = String(req.params.id);
      const answer = await db.transaction(async (tx) => {
        const row = await getRow(tx, id);
        if (row.status !== 'pending') {
          throw new HttpError('conflict', 'Someone else decided this in the meantime');
        }
        const [version] = await tx
          .select()
          .from(profileVersions)
          .where(
            and(eq(profileVersions.language, row.language), eq(profileVersions.isActive, true)),
          );
        if (!version?.pdfMediaId) {
          throw new HttpError('conflict', 'No approved profile exists in this language', {
            id: 'no_profile',
          });
        }
        const change = {
          status: 'approved' as const,
          profileVersionId: version.id,
          decidedBy: user.id,
          decidedAt: new Date(),
        };
        await tx.update(profileRequests).set(change).where(eq(profileRequests.id, id));
        // With emails, the link is made while sending and goes to the customer only
        const isSent = await mailer.queue(tx, {
          key: `profile:${id}`,
          template: 'profile',
          language: row.language,
          recipient: row.email,
          subject: row.email,
          entity: { type: 'profile_requests', id },
          sentBy: user.id,
        });
        const url = isSent ? null : await issueLink(tx, hash, { ...row, ...change });
        await auditEntry(tx, originOf(req, user.id), {
          action: 'profile_request.approved',
          ...about(row),
        });
        return { request: await presentOne(tx, id), url };
      });
      mailer.kick();
      return answer;
    }),

    route('profiles.approve', 'post', '/profile-requests/:id/reject', async ({ req, user }) => {
      const { note } = decideRequestSchema.parse(req.body);
      const id = String(req.params.id);
      return db.transaction(async (tx) => {
        const row = await getRow(tx, id);
        if (row.status !== 'pending') {
          throw new HttpError('conflict', 'Someone else decided this in the meantime');
        }
        await tx
          .update(profileRequests)
          .set({
            status: 'rejected',
            decisionNote: note || null,
            decidedBy: user.id,
            decidedAt: new Date(),
          })
          .where(eq(profileRequests.id, id));
        await auditEntry(tx, originOf(req, user.id), {
          action: 'profile_request.rejected',
          ...about(row),
        });
        return presentOne(tx, id);
      });
    }),

    /** A new link, for example when the old one has ended. The old one stops working. */
    route('profiles.approve', 'post', '/profile-requests/:id/link', async ({ req, user }) => {
      const id = String(req.params.id);
      return db.transaction(async (tx) => {
        const row = await getRow(tx, id);
        const url = await issueLink(tx, hash, row);
        await auditEntry(tx, originOf(req, user.id), {
          action: 'profile_request.link',
          ...about(row),
        });
        return { request: await presentOne(tx, id), url };
      });
    }),

    /**
     * Opens a document with its key. It needs a click on the page: mail programs that look at every
     * link would otherwise use up the downloads.
     */
    route('public', 'post', '/documents/open/:token', async ({ req }) => {
      limitOpening(ipHashOf(req));
      const [link] = await db
        .update(documentLinks)
        .set({ downloads: sql`${documentLinks.downloads} + 1` })
        .where(
          and(
            eq(documentLinks.tokenHash, hash(String(req.params.token))),
            isNull(documentLinks.revokedAt),
            gt(documentLinks.expiresAt, new Date()),
            sql`${documentLinks.downloads} < ${documentLinks.maxDownloads}`,
          ),
        )
        .returning();
      const [file] = link
        ? await db.select().from(mediaAssets).where(eq(mediaAssets.id, link.mediaId))
        : [];
      if (!file) throw new HttpError('not_found', 'This link has ended');
      const url = await store.signedUrl(file.objectKey, {
        seconds: LINK_SECONDS,
        filename: file.originalFilename,
      });
      return { url, expiresInSeconds: LINK_SECONDS };
    }),
  ];
}
