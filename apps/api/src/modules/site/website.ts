import { createHash } from 'node:crypto';
import {
  adminUsers,
  publishedSnapshots,
  templateActivations,
  websiteSettings,
  websiteTemplateConfigs,
  type Database,
} from '@prime/database';
import {
  publishedContentSchema,
  TEMPLATE_IDS,
  type PublishedContent,
  type TemplateId,
  type WebsiteStatus,
} from '@prime/shared';
import { and, asc, desc, eq, lt, lte } from 'drizzle-orm';
import type { Logger } from 'pino';
import { HttpError } from '../../http/errors';
import type { ObjectStore } from '../../storage';
import { auditEntry, type AuditOrigin } from '../audit/write';
import type { Library } from '../media/library';
import { readContent } from './content';
import type { SiteRenderer } from './renderer';

export const FALLBACK_TEMPLATE: TemplateId = 'a';
/** Names the version that visitors see. Changing this one small file switches the whole website. */
export const POINTER = 'current.json';
const KEPT_VERSIONS = 5;
const KEPT_REVISIONS = 20;
const HISTORY_LENGTH = 20;
const RETRY_MS = 30_000;

type Publication = { content: PublishedContent; sha: string; at: Date | null };
type Change = { origin: AuditOrigin } & (
  | { kind: 'publish' }
  | { kind: 'activate'; template: TemplateId; current: TemplateId }
  | { kind: 'restore'; current: TemplateId }
);
export type Website = ReturnType<typeof createWebsite>;

const checksum = (content: PublishedContent) =>
  createHash('sha256').update(JSON.stringify(content)).digest('hex');

export function createWebsite({
  db,
  library,
  store,
  renderer,
  log,
}: {
  db: Database;
  library: Library;
  store: ObjectStore;
  renderer: SiteRenderer | null;
  log: Pick<Logger, 'error' | 'info'>;
}) {
  const readDraft = async (): Promise<Publication> => {
    const content = await readContent({ db, library, log });
    return { content, sha: checksum(content), at: null };
  };

  async function readSettings() {
    const [settings] = await db.select().from(websiteSettings);
    if (!settings) throw new Error('The website settings are missing. Run "pnpm db seed"');
    const active = TEMPLATE_IDS.find((id) => id === settings.activeTemplateId);
    if (!active) {
      log.error({ template: settings.activeTemplateId }, 'unknown website template, using A');
    }
    return { ...settings, active: active ?? FALLBACK_TEMPLATE };
  }

  /**
   * The last publication, or null before the first one. A damaged one is skipped for the one
   * before it. Edits that nobody published never take its place.
   */
  async function readPublished(revision: number | null): Promise<Publication | null> {
    if (revision === null) return null;
    const rows = await db
      .select()
      .from(publishedSnapshots)
      .where(lte(publishedSnapshots.revision, revision))
      .orderBy(desc(publishedSnapshots.revision));
    for (const row of rows) {
      const content = publishedContentSchema.safeParse(row.content);
      if (content.success)
        return { content: content.data, sha: row.contentSha256, at: row.publishedAt };
      log.error({ revision: row.revision }, 'this publication is damaged, using the one before');
    }
    throw new Error('No publication can be read. Publish the website again');
  }
  /** Where a person can publish again, a damaged publication must not stand in the way. */
  const readPublishedIfPossible = (revision: number | null) =>
    readPublished(revision).catch((err: unknown) => {
      log.error({ err }, 'the published content cannot be read');
      return null;
    });

  /** What visitors see. Before the first publication that is the current content. */
  async function read(): Promise<{ content: PublishedContent; active: TemplateId }> {
    const { active, publishedRevision } = await readSettings();
    const { content } = (await readPublished(publishedRevision)) ?? (await readDraft());
    return { content, active };
  }

  // ---- Finished pages ----

  /** Equal inputs give the same folder, so an interrupted publication can simply run again. */
  const versionOf = (number: number, template: TemplateId, sha: string) =>
    `${number}-${template}-${sha.slice(0, 10)}-${renderer?.build ?? 'none'}`;

  async function storePages(version: string, content: PublishedContent, template: TemplateId) {
    if (!renderer) return;
    for (const { key, html } of await renderer.renderSite(content, template)) {
      await store.put('site', {
        key: `v/${version}/${key}`,
        body: Buffer.from(html),
        contentType: 'text/html; charset=utf-8',
      });
    }
  }
  async function readPointer(): Promise<string | null> {
    const text = await store.read('site', POINTER);
    try {
      return text ? String(JSON.parse(text).version) : null;
    } catch {
      return null;
    }
  }
  async function show(version: string) {
    await store.put('site', {
      key: POINTER,
      body: Buffer.from(JSON.stringify({ version })),
      contentType: 'application/json',
    });
    shown = version;
    log.info({ version }, 'the website shows a new version');
    await removeOldVersions(version).catch((err: unknown) =>
      log.error({ err }, 'old versions of the website stayed in the storage'),
    );
  }
  async function removeOldVersions(current: string) {
    const files = await store.list('site');
    const versionIn = (key: string) => /^v\/([^/]+)\//.exec(key)?.[1];
    const versions = [...new Set(files.flatMap(({ key }) => versionIn(key) ?? []))]
      .filter((version) => version !== current)
      .sort((x, y) => parseInt(y, 10) - parseInt(x, 10));
    const old = new Set(versions.slice(KEPT_VERSIONS - 1));
    const keys = files.map(({ key }) => key).filter((key) => old.has(versionIn(key) ?? ''));
    await store.remove('site', keys);
  }

  // ---- Changes, one after the other ----

  let shown: string | null = null;
  let queue: Promise<unknown> = Promise.resolve();
  function inTurn<T>(work: () => Promise<T>): Promise<T> {
    const result = queue.then(work);
    queue = result.catch(() => {});
    return result;
  }

  async function change(request: Change): Promise<void> {
    const settings = await readSettings();
    const isPublishing = request.kind === 'publish' || settings.publishedRevision === null;
    const published = await (isPublishing ? readPublishedIfPossible : readPublished)(
      settings.publishedRevision,
    );
    const next = isPublishing || !published ? await readDraft() : published;
    const isNew = next.sha !== published?.sha;

    if (request.kind !== 'publish' && request.current !== settings.active) {
      throw new HttpError('conflict', 'Someone else changed the template in the meantime');
    }
    const target =
      request.kind === 'publish'
        ? settings.active
        : request.kind === 'activate'
          ? request.template
          : await previousTemplate();
    if (!target) throw new HttpError('conflict', 'There is no earlier template');
    const switches = target !== settings.activeTemplateId;
    if (request.kind === 'publish' ? !isNew : !switches) return;

    // If a page cannot be drawn or stored, nothing has changed yet
    const number = settings.renderVersion + 1;
    const version = versionOf(number, target, next.sha);
    await storePages(version, next.content, target);

    const { origin } = request;
    await db.transaction(async (tx) => {
      let revision = settings.publishedRevision;
      if (isNew) {
        const [row] = await tx
          .insert(publishedSnapshots)
          .values({
            content: next.content,
            contentSha256: next.sha,
            publishedBy: origin.actorId,
          })
          .returning({ revision: publishedSnapshots.revision });
        revision = row?.revision ?? null;
      }
      const updated = await tx
        .update(websiteSettings)
        .set({
          activeTemplateId: target,
          publishedRevision: revision,
          renderVersion: number,
          updatedAt: new Date(),
        })
        .where(
          and(eq(websiteSettings.id, 1), eq(websiteSettings.renderVersion, settings.renderVersion)),
        )
        .returning({ id: websiteSettings.id });
      if (!updated.length) {
        throw new HttpError('conflict', 'The website was changed in the meantime');
      }
      if (request.kind !== 'publish') {
        await tx.insert(templateActivations).values({
          fromTemplateId: settings.active,
          toTemplateId: target,
          reason: request.kind,
          activatedBy: origin.actorId,
        });
        await auditEntry(tx, origin, {
          action: request.kind === 'activate' ? 'template.activated' : 'template.restored',
          summary: target.toUpperCase(),
          entityType: 'website_settings',
          entityId: '1',
          changes: { template: { from: settings.active, to: target } },
        });
      } else {
        await auditEntry(tx, origin, {
          action: 'website.published',
          summary: `#${revision}`,
          entityType: 'published_snapshots',
          entityId: String(revision),
        });
      }
      if (isNew && revision) {
        await tx
          .delete(publishedSnapshots)
          .where(lt(publishedSnapshots.revision, revision - KEPT_REVISIONS));
      }
    });

    if (!renderer) return;
    try {
      await show(version);
    } catch (err) {
      // The decision is stored. Only the visitors have to wait
      log.error({ err }, 'the new version is not visible yet, trying again');
      retryLater();
    }
  }

  async function previousTemplate(): Promise<TemplateId | null> {
    const [last] = await db
      .select({ from: templateActivations.fromTemplateId })
      .from(templateActivations)
      .orderBy(desc(templateActivations.activatedAt), desc(templateActivations.id))
      .limit(1);
    return last?.from ?? null;
  }

  /** Makes the visible website match the database: first start, new build, or a failed switch. */
  async function repair(): Promise<void> {
    const { publishedRevision } = await readSettings();
    if (publishedRevision === null) {
      await change({ kind: 'publish', origin: { actorId: null } });
    }
    if (!renderer) return;
    const settings = await readSettings();
    const published = await readPublished(settings.publishedRevision);
    if (!published) throw new Error('The website has no published content');
    const version = versionOf(settings.renderVersion, settings.active, published.sha);
    if ((await readPointer()) === version) {
      shown = version;
      return;
    }
    await storePages(version, published.content, settings.active);
    await show(version);
  }

  let timer: NodeJS.Timeout | undefined;
  function retryLater() {
    clearTimeout(timer);
    timer = setTimeout(start, RETRY_MS);
    timer.unref();
  }
  /** Runs in the background, so a slow storage does not stop the API from starting. */
  function start(): void {
    inTurn(repair).catch((err: unknown) => {
      log.error({ err }, 'the website could not be brought up to date, trying again');
      retryLater();
    });
  }

  async function status(): Promise<WebsiteStatus> {
    const settings = await readSettings();
    const [published, draft, templates, history] = await Promise.all([
      readPublishedIfPossible(settings.publishedRevision),
      readDraft(),
      db.select().from(websiteTemplateConfigs).orderBy(asc(websiteTemplateConfigs.templateId)),
      db
        .select({ row: templateActivations, actorName: adminUsers.name })
        .from(templateActivations)
        .leftJoin(adminUsers, eq(adminUsers.id, templateActivations.activatedBy))
        .orderBy(desc(templateActivations.activatedAt), desc(templateActivations.id))
        .limit(HISTORY_LENGTH),
    ]);
    const { active, renderVersion } = settings;
    return {
      active,
      previous: history[0]?.row.fromTemplateId ?? null,
      templates: templates.map(({ templateId, nameAr, nameEn, descriptionAr, descriptionEn }) => ({
        id: templateId,
        nameAr,
        nameEn,
        descriptionAr,
        descriptionEn,
      })),
      history: history.map(({ row, actorName }) => ({
        id: row.id,
        from: row.fromTemplateId,
        to: row.toTemplateId,
        reason: row.reason,
        actorName,
        at: row.activatedAt.toISOString(),
      })),
      publishedAt: published?.at?.toISOString() ?? null,
      hasChanges: published?.sha !== draft.sha,
      isLive:
        !renderer || (!!published && shown === versionOf(renderVersion, active, published.sha)),
    };
  }

  return {
    read,
    readDraft,
    status,
    start,
    change: (request: Change) => inTurn(() => change(request)),
    /** For tests and for the stop of the server. */
    settled: () => queue,
  };
}
