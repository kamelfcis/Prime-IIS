import {
  companySettings,
  contentTranslations,
  mediaAssets,
  mediaUsages,
  profileVersions,
  socialLinks,
  type Database,
} from '@prime/database';
import {
  approveProfileSchema,
  createProfileSchema,
  previewProfileSchema,
  profileContentSchema,
  saveProfileSchema,
  type Language,
  type Profile,
  type ProfileContent,
  type ProfileVersion,
} from '@prime/shared';
import { and, desc, eq, inArray, isNull, max } from 'drizzle-orm';
import { ulid } from 'ulid';
import { HttpError } from '../../http/errors';
import { route, type Route } from '../../http/routes';
import { readPrintFile } from '../../print/files';
import { auditEntry } from '../audit/write';
import { nextVersion, requireSeen } from '../content/changes';
import { readPictures, requirePictures } from '../content/pictures';
import type { ModuleContext } from '../index';
import { newBase, prepareOriginal } from '../media/library';
import {
  approvedContent,
  COVER,
  drawProfile,
  FIXED_PAGES,
  PROFILE_PAGES,
  visiblePages,
  type ProfileDocument,
} from './document';

type Row = typeof profileVersions.$inferSelect;
type Reader = Pick<Database, 'select'>;
const FILE_NAMES = {
  ar: 'PRIME-IIS-Company-Profile-AR.pdf',
  en: 'PRIME-IIS-Company-Profile-EN.pdf',
};

const present = (row: Row): ProfileVersion => ({
  id: row.id,
  language: row.language,
  version: row.version,
  status: row.status,
  isActive: row.isActive,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});
/** The stored content, or the approved pages when it is empty or damaged. */
const contentOf = (row: Row): ProfileContent => {
  const stored = profileContentSchema.safeParse(row.content);
  return stored.success ? stored.data : approvedContent(row.language);
};
const about = (row: Row) => ({
  summary: `${row.language.toUpperCase()} ${row.version}`,
  entityType: 'profile_versions',
  entityId: row.id,
});

export function profileRoutes({ db, store, library, printer, originOf }: ModuleContext): Route[] {
  async function getRow(tx: Reader, id: unknown): Promise<Row> {
    const [row] = await tx
      .select()
      .from(profileVersions)
      .where(eq(profileVersions.id, String(id)));
    if (!row) throw new HttpError('not_found', 'This version does not exist');
    return row;
  }
  async function getDraft(tx: Reader, id: unknown, seenAt: string): Promise<Row> {
    const row = await getRow(tx, id);
    if (row.status !== 'draft') {
      throw new HttpError('conflict', 'An approved version cannot be changed', { id: 'approved' });
    }
    requireSeen(row.updatedAt, seenAt);
    return row;
  }

  /** Refuses places that do not exist, and pictures that are not in the library. */
  async function check(tx: Reader, language: Language, content: ProfileContent) {
    const pages = PROFILE_PAGES[language];
    const places = (kind: 'texts' | 'pictures') =>
      new Set(pages.flatMap((page) => Object.keys(page[kind]).map((key) => `${page.id}.${key}`)));
    const [texts, pictures] = [places('texts'), places('pictures')];
    const ids = new Set(pages.map(({ id }) => id));
    const isKnown =
      Object.keys(content.texts).every((key) => texts.has(key)) &&
      Object.keys(content.pictures).every((key) => pictures.has(key)) &&
      [...content.order, ...content.hidden].every((id) => ids.has(id));
    if (!isKnown) {
      throw new HttpError('validation_failed', 'This page does not exist', { content: 'invalid' });
    }
    await requirePictures(
      tx,
      Object.fromEntries(
        Object.entries(content.pictures).map(([key, id]) => [`pictures.${key}`, id]),
      ),
    );
  }
  const pictureIds = (language: Language, content: ProfileContent) => [
    ...Object.values(content.pictures),
    ...PROFILE_PAGES[language].flatMap(({ pictures }) => Object.values(pictures)),
  ];

  async function readFacts(tx: Reader, language: Language) {
    const [[company], links, texts] = await Promise.all([
      tx.select().from(companySettings),
      tx.select().from(socialLinks).where(eq(socialLinks.isVisible, true)),
      tx
        .select()
        .from(contentTranslations)
        .where(
          and(
            eq(contentTranslations.sectionId, 'company-about'),
            eq(contentTranslations.language, language),
          ),
        ),
    ]);
    if (!company) throw new Error('The company settings are missing. Run "pnpm db seed"');
    const linkTo = (host: RegExp) =>
      links.find(({ url }) => host.test(url))?.url.replace(/\/$/, '') ?? null;
    const text = (field: string) => texts.find((item) => item.field === field)?.value ?? '';
    const instagram = linkTo(/\/\/(www\.)?instagram\.com\//i);
    return {
      facts: {
        phone: company.phone,
        whatsapp: company.whatsapp,
        email: company.email,
        sales: company.salesEmail ?? company.email,
        website: company.website,
        address: language === 'ar' ? company.addressAr : company.addressEn,
        instagram: instagram && `@${instagram.split('/').at(-1)}`,
        linkedin: linkTo(/linkedin\.com\//i)?.replace(/^https?:\/\/(www\.)?/, '') ?? null,
        links: linkTo(/\/\/linktr\.ee\//i),
      },
      about: { overview: text('overview'), mission: text('mission'), vision: text('vision') },
    };
  }
  const coverData = () =>
    `data:image/webp;base64,${readPrintFile('profile-cover.webp', 'apps/web/src/assets/profile-cover.webp').toString('base64')}`;

  /** For the screen, with addresses of the pictures. */
  async function drawForScreen(row: Row, content: ProfileContent, only?: string) {
    const picture = await readPictures(db, library, pictureIds(row.language, content));
    const document: ProfileDocument = {
      language: row.language,
      content,
      ...(await readFacts(db, row.language)),
      pictureUrl: (id) => (id === COVER ? coverData() : (picture(id)?.url ?? '')),
      only,
    };
    return drawProfile(document);
  }
  /** For the printer, with the pictures inside, because it cannot load anything. */
  async function drawForPrint(row: Row, content: ProfileContent): Promise<string> {
    const shown = visiblePages(row.language, content);
    const wanted = new Set(
      shown.flatMap((page) =>
        Object.entries(page.pictures).map(
          ([key, id]) => content.pictures[`${page.id}.${key}`] ?? id,
        ),
      ),
    );
    wanted.delete(COVER);
    const rows = wanted.size
      ? await db
          .select()
          .from(mediaAssets)
          .where(and(inArray(mediaAssets.id, [...wanted]), isNull(mediaAssets.deletedAt)))
      : [];
    const data = new Map<string, string>([[COVER, coverData()]]);
    for (const { id, objectKey, mimeType } of rows) {
      const bytes = await store.readBytes('public', objectKey);
      if (bytes) data.set(id, `data:${mimeType};base64,${bytes.toString('base64')}`);
    }
    const missing = [...wanted].filter((id) => !data.has(id));
    if (missing.length) {
      throw new HttpError('conflict', `Pictures are missing: ${missing.join(', ')}`, {
        id: 'picture_missing',
      });
    }
    return drawProfile({
      language: row.language,
      content,
      ...(await readFacts(db, row.language)),
      pictureUrl: (id) => data.get(id) ?? '',
    });
  }
  async function presentFull(tx: Reader, row: Row): Promise<Profile> {
    const content = contentOf(row);
    const picture = await readPictures(tx, library, pictureIds(row.language, content));
    return {
      ...present(row),
      content,
      pages: PROFILE_PAGES[row.language].map((page) => ({
        id: page.id,
        title: page.title,
        canHide: !FIXED_PAGES.includes(page.id),
        texts: Object.entries(page.texts).map(([key, approved]) => ({
          key: `${page.id}.${key}`,
          approved,
        })),
        pictures: Object.entries(page.pictures).map(([key, id]) => {
          const place = `${page.id}.${key}`;
          return { key: place, approvedId: id, picture: picture(content.pictures[place] ?? id) };
        }),
      })),
    };
  }
  /** Pictures inside a version cannot be deleted from the library. */
  async function noteUses(
    tx: Pick<Database, 'select' | 'insert' | 'delete'>,
    versionId: string,
    /** Nothing for a version that is about to be deleted. */
    shown: { language: Language; content: ProfileContent } | null,
  ) {
    await tx
      .delete(mediaUsages)
      .where(
        and(eq(mediaUsages.entityType, 'profile_versions'), eq(mediaUsages.entityId, versionId)),
      );
    if (!shown) return;
    const known = await tx
      .select({ id: mediaAssets.id })
      .from(mediaAssets)
      .where(inArray(mediaAssets.id, pictureIds(shown.language, shown.content)));
    if (!known.length) return;
    await tx.insert(mediaUsages).values(
      known.map(({ id: mediaId }) => ({
        mediaId,
        entityType: 'profile_versions',
        entityId: versionId,
        field: 'pictures',
      })),
    );
  }

  return [
    route('profiles.edit', 'get', '/profiles', async () => ({
      versions: (
        await db.select().from(profileVersions).orderBy(desc(profileVersions.version))
      ).map(present),
    })),

    /** Continues from the newest version, or from the approved pages. */
    route('profiles.edit', 'post', '/profiles', async ({ req, res, user }) => {
      const { language } = createProfileSchema.parse(req.body);
      const row = await db.transaction(async (tx) => {
        const [last] = await tx
          .select()
          .from(profileVersions)
          .where(eq(profileVersions.language, language))
          .orderBy(desc(profileVersions.version))
          .limit(1);
        const [numbers] = await tx
          .select({ last: max(profileVersions.version) })
          .from(profileVersions)
          .where(eq(profileVersions.language, language));
        const content = last ? contentOf(last) : approvedContent(language);
        const [created] = await tx
          .insert(profileVersions)
          .values({
            id: ulid(),
            language,
            version: Number(numbers?.last ?? 0) + 1,
            content,
            createdBy: user.id,
          })
          .returning();
        if (!created) throw new Error('The version was not stored');
        await noteUses(tx, created.id, { language, content });
        await auditEntry(tx, originOf(req, user.id), {
          action: 'profile.created',
          ...about(created),
        });
        return created;
      });
      res.status(201);
      return presentFull(db, row);
    }),

    route('profiles.edit', 'get', '/profiles/:id', async ({ req }) =>
      presentFull(db, await getRow(db, req.params.id)),
    ),

    route('profiles.edit', 'put', '/profiles/:id', async ({ req, user }) => {
      const { content, seenAt } = saveProfileSchema.parse(req.body);
      const id = String(req.params.id);
      await db.transaction(async (tx) => {
        const row = await getDraft(tx, id, seenAt);
        await check(tx, row.language, content);
        await tx
          .update(profileVersions)
          .set({ content, updatedAt: nextVersion(row.updatedAt) })
          .where(eq(profileVersions.id, id));
        await noteUses(tx, id, { language: row.language, content });
        await auditEntry(tx, originOf(req, user.id), { action: 'profile.updated', ...about(row) });
      });
      return presentFull(db, await getRow(db, id));
    }),

    route('profiles.edit', 'delete', '/profiles/:id', async ({ req, user }) => {
      await db.transaction(async (tx) => {
        const row = await getRow(tx, req.params.id);
        if (row.status !== 'draft') {
          throw new HttpError('conflict', 'An approved version cannot be deleted', {
            id: 'approved',
          });
        }
        await noteUses(tx, row.id, null);
        await tx.delete(profileVersions).where(eq(profileVersions.id, row.id));
        await auditEntry(tx, originOf(req, user.id), { action: 'profile.deleted', ...about(row) });
      });
    }),

    route('profiles.edit', 'post', '/profiles/:id/preview', async ({ req }) => {
      const { content, page } = previewProfileSchema.parse(req.body);
      return { html: await drawForScreen(await getRow(db, req.params.id), content, page) };
    }),

    /** A draft is printed as it is now. An approved version gives the file that customers get. */
    route('profiles.edit', 'post', '/profiles/:id/pdf', async ({ req, res, user }) => {
      const row = await getRow(db, req.params.id);
      await auditEntry(db, originOf(req, user.id), { action: 'document.opened', ...about(row) });
      if (row.pdfMediaId) {
        const [file] = await db
          .select()
          .from(mediaAssets)
          .where(eq(mediaAssets.id, row.pdfMediaId));
        const bytes = file && (await store.readBytes('private', file.objectKey));
        if (!bytes) throw new HttpError('not_found', 'The file is missing');
        res.type('application/pdf');
        return bytes;
      }
      if (!printer) throw new HttpError('unavailable', 'This server cannot make PDF files');
      res.type('application/pdf');
      return printer.print(await drawForPrint(row, contentOf(row)));
    }),

    /** Prints the document, stores it privately and makes it the one that customers get. */
    route('profiles.approve', 'post', '/profiles/:id/approve', async ({ req, user }) => {
      const { seenAt } = approveProfileSchema.parse(req.body);
      const row = await getDraft(db, req.params.id, seenAt);
      if (!printer) throw new HttpError('unavailable', 'This server cannot make PDF files');
      const paper = await drawForPrint(row, contentOf(row));
      // Nothing in [brackets] may reach a customer
      const text = paper.replace(/<style>[\s\S]*?<\/style>|<[^>]*>/g, ' ');
      const placeholder = /\[[^\][]+\]/.exec(text)?.[0];
      if (placeholder) {
        throw new HttpError('validation_failed', `Replace ${placeholder} first`, {
          content: 'placeholder',
        });
      }
      const bytes = await printer.print(paper);
      const mediaId = ulid();
      const prepared = prepareOriginal(bytes, newBase('company-profiles', mediaId), {
        filename: FILE_NAMES[row.language],
        contentType: 'application/pdf',
      });
      const origin = originOf(req, user.id);
      await library.save('private', prepared, () =>
        db.transaction(async (tx) => {
          const now = await getDraft(tx, row.id, seenAt);
          await tx.insert(mediaAssets).values({
            ...prepared.columns,
            id: mediaId,
            visibility: 'private',
            originalFilename: FILE_NAMES[row.language],
            processingStatus: 'ready',
            uploadedBy: user.id,
          });
          await tx
            .update(profileVersions)
            .set({ isActive: false })
            .where(
              and(eq(profileVersions.language, row.language), eq(profileVersions.isActive, true)),
            );
          await tx
            .update(profileVersions)
            .set({
              status: 'approved',
              isActive: true,
              pdfMediaId: mediaId,
              updatedAt: nextVersion(now.updatedAt),
            })
            .where(eq(profileVersions.id, row.id));
          await auditEntry(tx, origin, { action: 'profile.approved', ...about(row) });
        }),
      );
      return presentFull(db, await getRow(db, row.id));
    }),

    /** Back to an earlier approved version. Its file already exists. */
    route('profiles.approve', 'post', '/profiles/:id/activate', async ({ req, user }) => {
      await db.transaction(async (tx) => {
        const row = await getRow(tx, req.params.id);
        if (row.status !== 'approved') {
          throw new HttpError('conflict', 'Only an approved version can be active');
        }
        await tx
          .update(profileVersions)
          .set({ isActive: false })
          .where(eq(profileVersions.language, row.language));
        await tx
          .update(profileVersions)
          .set({ isActive: true })
          .where(eq(profileVersions.id, row.id));
        await auditEntry(tx, originOf(req, user.id), {
          action: 'profile.activated',
          ...about(row),
        });
      });
      return presentFull(db, await getRow(db, req.params.id));
    }),
  ];
}
