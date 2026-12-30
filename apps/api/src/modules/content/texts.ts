import {
  contentSections,
  contentTranslations,
  mediaUsages,
  PRESENTATIONS,
  websiteTemplateConfigs,
  type Database,
} from '@prime/database';
import {
  CONTENT_SECTIONS,
  LANGUAGES,
  presentationSchemas,
  SECTION_IDS,
  sectionInputSchema,
  seenAtSchema,
  TEMPLATE_IDS,
  TEMPLATE_PICTURES,
  templateInputSchemas,
  type ContentSection,
  type SectionId,
  type TemplateContent,
  type TemplateId,
} from '@prime/shared';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { HttpError } from '../../http/errors';
import { route, type Route } from '../../http/routes';
import { auditEntry } from '../audit/write';
import type { ModuleContext } from '../index';
import { changedFields, nextVersion, requireSeen } from './changes';
import type { Reader } from './kinds';
import { readPictures, requirePictures } from './pictures';

const find = <T extends string>(list: readonly T[], id: unknown): T => {
  const found = list.find((known) => known === id);
  if (!found) throw new HttpError('not_found', 'This page does not exist');
  return found;
};

async function readSections(db: Reader): Promise<ContentSection[]> {
  const rows = await db.select().from(contentSections);
  const translations = await db.select().from(contentTranslations);
  return SECTION_IDS.flatMap((id) => {
    const row = rows.find((item) => item.id === id);
    if (!row) return [];
    const value = (field: string, language: string) =>
      translations.find(
        (item) => item.sectionId === id && item.field === field && item.language === language,
      )?.value ?? '';
    const texts = Object.fromEntries(
      CONTENT_SECTIONS[id].fields.map((field) => [
        field,
        { ar: value(field, 'ar'), en: value(field, 'en') },
      ]),
    );
    return [{ id, isVisible: row.isVisible, texts, updatedAt: row.updatedAt.toISOString() }];
  });
}
async function readSection(db: Reader, id: SectionId): Promise<ContentSection> {
  const section = (await readSections(db)).find((item) => item.id === id);
  if (!section) throw new HttpError('not_found', 'This section does not exist');
  return section;
}

export function textRoutes({ db, library, originOf }: ModuleContext): Route[] {
  async function readTemplate(tx: Reader, id: TemplateId) {
    const [row] = await tx
      .select()
      .from(websiteTemplateConfigs)
      .where(eq(websiteTemplateConfigs.templateId, id));
    if (!row) throw new HttpError('not_found', 'This template does not exist');
    const schema = presentationSchemas[id];
    const stored = schema.safeParse(row.presentation);
    // The website shows the approved texts in this case, so the form does too
    const presentation = stored.success ? stored.data : schema.parse(PRESENTATIONS[id]);
    return { row, presentation };
  }
  async function presentTemplate(tx: Reader, id: TemplateId): Promise<TemplateContent> {
    const { row, presentation } = await readTemplate(tx, id);
    const places = TEMPLATE_PICTURES[id];
    const picture = await readPictures(
      tx,
      library,
      places.map((place) => presentation.pictures[place]),
    );
    return {
      id,
      ar: presentation.ar,
      en: presentation.en,
      pictures: Object.fromEntries(
        places.map((place) => [place, picture(presentation.pictures[place])]),
      ),
      order: presentation.order,
      updatedAt: row.updatedAt.toISOString(),
    };
  }
  /** The template names its pictures inside a text, so their use is noted beside it. */
  async function noteUses(
    tx: Pick<Database, 'insert' | 'delete'>,
    id: TemplateId,
    pictureIds: string[],
  ) {
    await tx
      .delete(mediaUsages)
      .where(
        and(eq(mediaUsages.entityType, 'website_template_configs'), eq(mediaUsages.entityId, id)),
      );
    if (!pictureIds.length) return;
    await tx.insert(mediaUsages).values(
      [...new Set(pictureIds)].map((mediaId) => ({
        mediaId,
        entityType: 'website_template_configs',
        entityId: id,
        field: 'pictures',
      })),
    );
  }

  return [
    route('content.edit', 'get', '/content/sections', async () => ({
      sections: await readSections(db),
    })),

    route('content.edit', 'put', '/content/sections/:id', async ({ req, user }) => {
      const id = find(SECTION_IDS, req.params.id);
      const { isVisible, texts, seenAt } = sectionInputSchema(id).parse(req.body);
      return db.transaction(async (tx) => {
        const before = await readSection(tx, id);
        const updatedAt = new Date(before.updatedAt);
        requireSeen(updatedAt, seenAt);
        const fields = [
          ...changedFields({ isVisible: before.isVisible }, { isVisible }),
          ...changedFields(before.texts, texts),
        ];
        if (!fields.length) return before;
        await tx
          .update(contentSections)
          .set({ isVisible, updatedAt: nextVersion(updatedAt) })
          .where(eq(contentSections.id, id));
        for (const [field, pair] of Object.entries(texts)) {
          for (const language of LANGUAGES) {
            const value = pair[language];
            await tx
              .insert(contentTranslations)
              .values({ sectionId: id, field, language, value })
              .onConflictDoUpdate({
                target: [
                  contentTranslations.sectionId,
                  contentTranslations.field,
                  contentTranslations.language,
                ],
                set: { value, updatedAt: new Date() },
              });
          }
        }
        await auditEntry(tx, originOf(req, user.id), {
          action: 'content.updated',
          summary: id,
          entityType: 'sections',
          entityId: id,
          changes: { fields },
        });
        return readSection(tx, id);
      });
    }),

    route('content.edit', 'get', '/content/templates/:id', ({ req }) =>
      presentTemplate(db, find(TEMPLATE_IDS, req.params.id)),
    ),

    route('content.edit', 'put', '/content/templates/:id', async ({ req, user }) => {
      const id = find(TEMPLATE_IDS, req.params.id);
      const { seenAt } = z.object({ seenAt: seenAtSchema }).parse(req.body);
      const { ar, en, order, pictures } = templateInputSchemas[id].parse(req.body);
      const chosen = Object.fromEntries(
        TEMPLATE_PICTURES[id].map((place) => [place, pictures[place] ?? null]),
      );
      return db.transaction(async (tx) => {
        const { row, presentation } = await readTemplate(tx, id);
        requireSeen(row.updatedAt, seenAt);
        await requirePictures(
          tx,
          Object.fromEntries(
            Object.entries(chosen).map(([place, mediaId]) => [`pictures.${place}`, mediaId]),
          ),
        );
        // Places that cannot be changed here keep what they have
        const kept = Object.entries(presentation.pictures).filter(([place]) => !(place in chosen));
        const next = {
          ar,
          en,
          order,
          frames: presentation.frames,
          pictures: Object.fromEntries([
            ...kept,
            ...Object.entries(chosen).filter(([, mediaId]) => mediaId),
          ]) as Record<string, string>,
        };
        const fields = changedFields(presentation, next);
        if (fields.length) {
          await tx
            .update(websiteTemplateConfigs)
            .set({ presentation: next, updatedAt: nextVersion(row.updatedAt) })
            .where(eq(websiteTemplateConfigs.templateId, id));
          if (fields.includes('pictures')) {
            // The frames of the motor can be missing in a new installation
            const all = [...Object.values(next.pictures), ...next.frames];
            const known = await readPictures(tx, library, all);
            await noteUses(
              tx,
              id,
              all.filter((mediaId) => known(mediaId)),
            );
          }
          await auditEntry(tx, originOf(req, user.id), {
            action: 'content.updated',
            summary: id.toUpperCase(),
            entityType: 'template_texts',
            entityId: id,
            changes: { fields },
          });
        }
        return presentTemplate(tx, id);
      });
    }),
  ];
}
