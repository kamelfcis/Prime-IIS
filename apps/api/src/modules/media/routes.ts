import { mediaAssets, type Database } from '@prime/database';
import {
  FILE_NAME_HEADER,
  mediaQuerySchema,
  PRIVATE_FOLDERS,
  PUBLIC_FOLDERS,
  updateMediaSchema,
  UPLOAD_LIMIT_BYTES,
  type MediaDetail,
  type MediaPage,
  type UploadResult,
} from '@prime/shared';
import { and, count, desc, eq, like, or, sql } from 'drizzle-orm';
import type { Request } from 'express';
import { z } from 'zod';
import { HttpError } from '../../http/errors';
import { requireAccess, route, type Route } from '../../http/routes';
import { auditEntry } from '../audit/write';
import type { ModuleContext } from '../index';
import {
  cleanFilename,
  keysOf,
  newBase,
  notDeleted,
  preparePicture,
  type MediaRow,
} from './library';
import { checksum } from './pictures';
import { findUses } from './uses';

const LINK_SECONDS = 5 * 60;
const uploadBody = { limitBytes: UPLOAD_LIMIT_BYTES };
const uploadQuery = z.object({ folder: z.enum(PUBLIC_FOLDERS) });

/** Percent-encoded, because a header cannot hold Arabic letters. */
function filenameOf(req: Request): string {
  try {
    return cleanFilename(decodeURIComponent(req.get(FILE_NAME_HEADER) ?? ''));
  } catch {
    return 'picture';
  }
}

async function getRow(
  db: Pick<Database, 'select'>,
  id: unknown,
  visibility: MediaRow['visibility'],
): Promise<MediaRow> {
  const [row] = await db
    .select()
    .from(mediaAssets)
    .where(and(eq(mediaAssets.id, String(id)), eq(mediaAssets.visibility, visibility), notDeleted));
  if (!row) throw new HttpError('not_found', 'This file does not exist');
  return row;
}

export function mediaRoutes({ db, store, library, originOf }: ModuleContext): Route[] {
  const about = (row: MediaRow) => ({
    summary: row.originalFilename,
    entityType: 'media_assets',
    entityId: row.id,
  });
  const detail = async (row: MediaRow): Promise<MediaDetail> => ({
    ...library.present(row),
    uses: await findUses(db, row.id),
  });

  return [
    route('media.manage', 'get', '/media', async ({ req }): Promise<MediaPage> => {
      const { page, pageSize, q, folder } = mediaQuerySchema.parse(req.query);
      // "%" and "_" are ordinary characters for the person who searches
      const pattern = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
      const where = and(
        eq(mediaAssets.visibility, 'public'),
        notDeleted,
        folder ? like(mediaAssets.objectKey, `${folder}/%`) : undefined,
        q
          ? or(
              ...[mediaAssets.originalFilename, mediaAssets.altAr, mediaAssets.altEn].map(
                (column) => sql`${column} like ${pattern} escape '\\'`,
              ),
            )
          : undefined,
      );
      const [rows, totals] = await db.batch([
        db
          .select()
          .from(mediaAssets)
          .where(where)
          .orderBy(desc(mediaAssets.createdAt), desc(mediaAssets.id))
          .limit(pageSize)
          .offset((page - 1) * pageSize),
        db.select({ total: count() }).from(mediaAssets).where(where),
      ]);
      return { items: rows.map(library.present), total: totals[0]?.total ?? 0, page, pageSize };
    }),

    route(
      'media.manage',
      'post',
      '/media',
      async ({ req, res, user }): Promise<UploadResult> => {
        const { folder } = uploadQuery.parse(req.query);
        const bytes: Buffer = req.body;
        const { row, reused } = await library.add(
          { bytes, filename: filenameOf(req), folder, uploadedBy: user.id },
          (base) => preparePicture(bytes, base),
          (tx, created) =>
            auditEntry(tx, originOf(req, user.id), {
              action: 'media.uploaded',
              ...about(created),
            }),
        );
        if (!reused) res.status(201);
        return { item: library.present(row), reused };
      },
      uploadBody,
    ),

    route('media.manage', 'get', '/media/:id', async ({ req }) =>
      detail(await getRow(db, req.params.id, 'public')),
    ),

    route('media.manage', 'patch', '/media/:id', async ({ req, user }) => {
      const changes = updateMediaSchema.parse(req.body);
      const row = await getRow(db, req.params.id, 'public');
      await db.batch([
        db
          .update(mediaAssets)
          .set({ ...changes, updatedAt: new Date() })
          .where(eq(mediaAssets.id, row.id)),
        auditEntry(db, originOf(req, user.id), { action: 'media.updated', ...about(row) }),
      ]);
      return detail({ ...row, ...changes } as MediaRow);
    }),

    /** The id stays, so every place that uses the picture shows the new one. */
    route(
      'media.manage',
      'put',
      '/media/:id/file',
      async ({ req, user }) => {
        const bytes: Buffer = req.body;
        const row = await getRow(db, req.params.id, 'public');
        const findOther = async () => {
          const same = await library.findSame(checksum(bytes), 'public');
          if (same && same.id !== row.id) {
            throw new HttpError('conflict', 'This picture is already in the library', {
              file: 'duplicate',
            });
          }
          return same;
        };
        if (await findOther()) return detail(row);
        const prepared = await preparePicture(bytes, newBase(library.folderOf(row), row.id));
        const changes = { ...prepared.columns, originalFilename: filenameOf(req) };
        // The old files stay for pages that are already published. "pnpm media clean" removes them
        try {
          await library.save('public', prepared, () =>
            db.batch([
              db
                .update(mediaAssets)
                .set({ ...changes, updatedAt: new Date() })
                .where(eq(mediaAssets.id, row.id)),
              auditEntry(db, originOf(req, user.id), {
                action: 'media.replaced',
                ...about({ ...row, ...changes }),
              }),
            ]),
          );
        } catch (error) {
          // Someone else stored the same picture at the same moment
          await findOther();
          throw error;
        }
        return detail({ ...row, ...changes });
      },
      uploadBody,
    ),

    route('media.manage', 'delete', '/media/:id', async ({ req, user }) => {
      const row = await db.transaction(async (tx) => {
        const found = await getRow(tx, req.params.id, 'public');
        const uses = await findUses(tx, found.id);
        if (uses.length) {
          throw new HttpError('conflict', 'This picture is in use', undefined, { uses });
        }
        await tx
          .update(mediaAssets)
          .set({ deletedAt: new Date() })
          .where(eq(mediaAssets.id, found.id));
        await auditEntry(tx, originOf(req, user.id), { action: 'media.deleted', ...about(found) });
        return found;
      });
      await store.remove('public', keysOf(row)).catch((err: unknown) => {
        // The picture is gone for everyone who looks. The file is only waste now
        req.log.error({ err }, 'files of a deleted picture stayed in the storage');
      });
      return undefined;
    }),

    /** The right depends on the kind of document, so it is checked here. */
    route('account', 'post', '/documents/:id/link', async ({ req, user }) => {
      const row = await getRow(db, req.params.id, 'private');
      const folder = library.folderOf(row) as keyof typeof PRIVATE_FOLDERS;
      requireAccess(PRIVATE_FOLDERS[folder] ?? 'users.manage', user);
      const url = await store.signedUrl(row.objectKey, {
        seconds: LINK_SECONDS,
        filename: row.originalFilename,
      });
      await auditEntry(db, originOf(req, user.id), { action: 'document.opened', ...about(row) });
      return { url, expiresInSeconds: LINK_SECONDS };
    }),
  ];
}
