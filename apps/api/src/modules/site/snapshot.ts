import {
  companySettings,
  contentSections,
  contentTranslations,
  equipmentBrands,
  HOME_SEO,
  mediaAssets,
  PRESENTATIONS,
  productCategories,
  seoSettings,
  services,
  SHARED_TEXTS,
  socialLinks,
  websiteSettings,
  websiteTemplateConfigs,
  type Database,
} from '@prime/database';
import {
  presentationSchemas,
  siteSnapshotSchema,
  TEMPLATE_IDS,
  type Language,
  type SitePicture,
  type SiteSnapshot,
  type TemplateId,
} from '@prime/shared';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { Logger } from 'pino';
import type { Library, MediaRow } from '../media/library';

export const FALLBACK_TEMPLATE: TemplateId = 'a';

type Options = {
  db: Database;
  library: Library;
  log: Pick<Logger, 'error'>;
  language: Language;
  /** Another template than the active one, for a preview. */
  template?: TemplateId;
};

/** Reads the published content once and puts it into the shape that every template understands. */
export async function buildSnapshot(options: Options): Promise<SiteSnapshot> {
  const { db, library, log, language } = options;
  const [
    companies,
    settings,
    templates,
    serviceRows,
    categoryRows,
    brandRows,
    links,
    sections,
    translations,
    seo,
  ] = await db.batch([
    db.select().from(companySettings),
    db.select().from(websiteSettings),
    db.select().from(websiteTemplateConfigs),
    db
      .select()
      .from(services)
      .where(and(eq(services.status, 'published'), isNull(services.deletedAt)))
      .orderBy(asc(services.position), asc(services.id)),
    db
      .select()
      .from(productCategories)
      .where(and(eq(productCategories.status, 'published'), isNull(productCategories.deletedAt)))
      .orderBy(asc(productCategories.position), asc(productCategories.id)),
    db
      .select()
      .from(equipmentBrands)
      .where(and(eq(equipmentBrands.status, 'published'), isNull(equipmentBrands.deletedAt)))
      .orderBy(asc(equipmentBrands.position), asc(equipmentBrands.id)),
    db
      .select()
      .from(socialLinks)
      .where(eq(socialLinks.isVisible, true))
      .orderBy(asc(socialLinks.position)),
    db.select().from(contentSections).where(eq(contentSections.page, 'home')),
    db.select().from(contentTranslations).where(eq(contentTranslations.language, language)),
    db
      .select()
      .from(seoSettings)
      .where(and(eq(seoSettings.path, '/'), eq(seoSettings.language, language))),
  ]);
  const [company] = companies;
  if (!company) throw new Error('The company settings are missing. Run "pnpm db seed"');

  const wanted = options.template ?? settings[0]?.activeTemplateId;
  const known = TEMPLATE_IDS.find((id) => id === wanted);
  if (!known) log.error({ template: wanted }, 'unknown website template, showing the fallback');
  const template = known ?? FALLBACK_TEMPLATE;
  const stored = presentationSchemas[template].safeParse(
    templates.find(({ templateId }) => templateId === template)?.presentation,
  );
  if (!stored.success) {
    log.error({ template }, 'the texts of this template are damaged, showing the approved ones');
  }
  const presentation = stored.success
    ? stored.data
    : presentationSchemas[template].parse(PRESENTATIONS[template]);

  const ids = [
    company.logoMediaId,
    company.logoReversedMediaId,
    ...serviceRows.map(({ mediaId }) => mediaId),
    ...categoryRows.map(({ mediaId }) => mediaId),
    ...Object.values(presentation.pictures),
    ...presentation.frames,
  ].filter((id) => id !== null);
  const media = ids.length
    ? await db
        .select()
        .from(mediaAssets)
        .where(
          and(
            inArray(mediaAssets.id, [...new Set(ids)]),
            eq(mediaAssets.visibility, 'public'),
            isNull(mediaAssets.deletedAt),
          ),
        )
    : [];
  const pictures = new Map(media.map((row) => [row.id, toPicture(row)]));
  /** A picture that is not in the library is left out. The templates can live without any. */
  const picture = (id: string | null | undefined) => (id ? pictures.get(id) : undefined) ?? null;

  function toPicture(row: MediaRow): SitePicture {
    const { url, width, height, sources } = library.present(row);
    return { url, width, height, sources, alt: language === 'ar' ? row.altAr : row.altEn };
  }
  const local = <
    Row extends { nameAr: string; nameEn: string; descriptionAr: string; descriptionEn: string },
  >(
    row: Row,
  ) =>
    language === 'ar'
      ? { name: row.nameAr, description: row.descriptionAr }
      : { name: row.nameEn, description: row.descriptionEn };

  const keyOf = new Map(sections.map(({ id, key }) => [id, key]));
  const texts = Object.fromEntries(
    Object.entries(SHARED_TEXTS).map(([name, value]) => [name, value[language]]),
  );
  for (const { sectionId, field, value } of translations) {
    const key = keyOf.get(sectionId);
    if (key) texts[`${key}.${field}`] = value;
  }

  return siteSnapshotSchema.parse({
    language,
    template,
    presentation: presentation[language],
    company: {
      name: company.name,
      fullName: (language === 'ar' && company.fullNameAr) || company.fullNameEn,
      phone: company.phone,
      whatsapp: company.whatsapp,
      email: company.email,
      salesEmail: company.salesEmail,
      address: language === 'ar' ? company.addressAr : company.addressEn,
      website: company.website,
      logo: picture(company.logoMediaId),
      logoReversed: picture(company.logoReversedMediaId),
    },
    services: serviceRows.map((row) => ({
      id: row.id,
      ...local(row),
      availability: row.availability,
      picture: picture(row.mediaId),
    })),
    categories: categoryRows.map((row) => ({
      id: row.id,
      ...local(row),
      quoteNeeds: language === 'ar' ? row.quoteNeedsAr : row.quoteNeedsEn,
      picture: picture(row.mediaId),
    })),
    brands: brandRows.map(({ id, name }) => ({ id, name })),
    social: links.map(({ platform, label, url }) => ({ platform, label, url })),
    texts,
    hiddenSections: sections.filter(({ isVisible }) => !isVisible).map(({ key }) => key),
    seo: seo[0] ? { title: seo[0].title, description: seo[0].description } : HOME_SEO[language],
    pictures: Object.fromEntries(
      Object.entries(presentation.pictures).flatMap(([place, id]) => {
        const found = picture(id);
        return found ? [[place, found]] : [];
      }),
    ),
    // Half an animation is worse than none
    frames: presentation.frames.every((id) => pictures.has(id))
      ? presentation.frames.map((id) => picture(id))
      : [],
  });
}
