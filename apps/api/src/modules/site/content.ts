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
  websiteTemplateConfigs,
  type Database,
} from '@prime/database';
import {
  presentationSchemas,
  publishedContentSchema,
  type Language,
  type OrderedSection,
  type SectionId,
  type SitePicture,
  type PublishedContent,
  type TemplateId,
} from '@prime/shared';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { Logger } from 'pino';
import type { Library, MediaRow } from '../media/library';

const PRIVACY: SectionId = 'privacy-policy';
const inAllTemplates = publishedContentSchema.shape.ar;
type Options = { db: Database; library: Library; log: Pick<Logger, 'error'> };

/** Reads everything that visitors may see, once, for both languages and all templates. */
export async function readContent({ db, library, log }: Options): Promise<PublishedContent> {
  const [
    companies,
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
    db.select().from(contentSections),
    db
      .select()
      .from(contentTranslations)
      .orderBy(asc(contentTranslations.sectionId), asc(contentTranslations.field)),
    db.select().from(seoSettings).where(eq(seoSettings.path, '/')),
  ]);
  const [company] = companies;
  if (!company) throw new Error('The company settings are missing. Run "pnpm db seed"');

  const presentationOf = <Id extends TemplateId>(id: Id) => {
    const schema = presentationSchemas[id];
    const stored = schema.safeParse(
      templates.find(({ templateId }) => templateId === id)?.presentation,
    );
    if (stored.success) return stored.data;
    log.error({ template: id }, 'the texts of this template are damaged, using the approved ones');
    return schema.parse(PRESENTATIONS[id]);
  };
  const presentations = { a: presentationOf('a'), b: presentationOf('b'), c: presentationOf('c') };

  const ids = [
    company.logoMediaId,
    company.logoReversedMediaId,
    ...serviceRows.map(({ mediaId }) => mediaId),
    ...categoryRows.map(({ mediaId }) => mediaId),
    ...brandRows.map(({ logoMediaId }) => logoMediaId),
    ...seo.map(({ ogMediaId }) => ogMediaId),
    ...Object.values(presentations).flatMap(({ pictures, frames }) => [
      ...Object.values(pictures),
      ...frames,
    ]),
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
  const rows = new Map(media.map((row) => [row.id, row]));
  const homeSections = sections.filter(({ page }) => page === 'home');
  const keyOf = new Map(homeSections.map(({ id, key }) => [id, key]));
  const showsPrivacy = sections.some(({ id, isVisible }) => id === PRIVACY && isVisible);

  const inLanguage = (language: Language): PublishedContent[Language] => {
    /** A picture that is not in the library is left out. The templates can live without any. */
    const picture = (id: string | null | undefined) => {
      const row = id ? rows.get(id) : undefined;
      return row ? toPicture(row) : null;
    };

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

    const texts = Object.fromEntries(
      Object.entries(SHARED_TEXTS).map(([name, value]) => [name, value[language]]),
    );
    for (const { sectionId, field, value, language: of } of translations) {
      const key = keyOf.get(sectionId);
      if (key && of === language) texts[`${key}.${field}`] = value;
    }

    const found = seo.find((row) => row.language === language);
    const shared = {
      language,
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
      brands: brandRows.map(({ id, name, logoMediaId, logoShown }) => ({
        id,
        name,
        logo: logoShown ? picture(logoMediaId) : null,
      })),
      social: links.map(({ platform, label, url }) => ({ platform, label, url })),
      texts,
      hiddenSections: homeSections.filter(({ isVisible }) => !isVisible).map(({ key }) => key),
      seo: {
        ...(found ? { title: found.title, description: found.description } : HOME_SEO[language]),
        picture: picture(found?.ogMediaId),
      },
      privacy:
        (showsPrivacy &&
          translations.find((row) => row.sectionId === PRIVACY && row.language === language)
            ?.value) ||
        null,
    };

    const own = ({
      pictures,
      frames,
      order,
    }: {
      pictures: Record<string, string>;
      frames: string[];
      order: OrderedSection[];
    }) => ({
      sectionOrder: order,
      pictures: Object.fromEntries(
        Object.entries(pictures).flatMap(([place, id]) => {
          const shown = picture(id);
          return shown ? [[place, shown]] : [];
        }),
      ),
      // Half an animation is worse than none
      frames: frames.every((id) => rows.has(id)) ? frames.map((id) => picture(id)) : [],
    });
    const { a, b, c } = presentations;
    return inAllTemplates.parse({
      a: { ...shared, template: 'a', presentation: a[language], ...own(a) },
      b: { ...shared, template: 'b', presentation: b[language], ...own(b) },
      c: { ...shared, template: 'c', presentation: c[language], ...own(c) },
    });
  };
  return { ar: inLanguage('ar'), en: inLanguage('en') };
}
