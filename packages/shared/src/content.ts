import { z } from 'zod';
import { emailSchema } from './accounts';
import { PUBLISH_STATUSES, SERVICE_AVAILABILITIES, TEMPLATE_IDS, type TemplateId } from './domain';
import { LANGUAGES } from './language';
import { mediaItemSchema } from './media';
import type { Permission } from './permissions';
import { ORDERED_SECTIONS, presentationTextSchemas } from './site';

// The forms of the dashboard and the API use the same rules. Messages are codes for the texts.

export const optional = (max: number) =>
  z.string().trim().max(max, { error: 'too_long' }).default('');
export const required = (max: number) =>
  z.string().trim().min(1, { error: 'required' }).max(max, { error: 'too_long' });
/** An empty field is stored as "unknown", so the website can leave it out. */
export const orNull = <T extends z.ZodType<string>>(schema: T) =>
  z.preprocess(
    (value) => (typeof value === 'string' && !value.trim() ? null : value),
    schema.nullable(),
  );
/** Only web addresses. Anything else in a link could run code. */
export const webAddressSchema = z
  .string()
  .trim()
  .max(500, { error: 'too_long' })
  .regex(/^https?:\/\/[^\s/]+\.[^\s]+$/i, { error: 'invalid_url' })
  .pipe(z.url({ error: 'invalid_url' }));
/** International, because links to call or to WhatsApp need the country code. */
export const phone = z
  .string()
  .transform((value) => value.replace(/[\s()-]/g, ''))
  .pipe(z.string().regex(/^\+[1-9]\d{7,14}$/, { error: 'invalid_phone' }));
const mediaId = orNull(z.string().max(64)).default(null);
const lines = (max: number) =>
  z
    .array(z.string())
    .transform((all) => all.map((line) => line.trim()).filter(Boolean))
    .pipe(z.array(z.string().max(200, { error: 'too_long' })).max(max, { error: 'too_many' }))
    .default([]);

const names = { nameAr: required(120), nameEn: required(120) };
const descriptions = { descriptionAr: optional(600), descriptionEn: optional(600) };

/** Lists that the dashboard manages in the same way. */
export const itemInputSchemas = {
  services: z.object({
    ...names,
    ...descriptions,
    availability: z.enum(SERVICE_AVAILABILITIES),
    mediaId,
  }),
  categories: z.object({
    ...names,
    ...descriptions,
    quoteNeedsAr: lines(12),
    quoteNeedsEn: lines(12),
    mediaId,
  }),
  brands: z
    .object({
      name: required(80),
      scopeAr: optional(300),
      scopeEn: optional(300),
      mediaId,
      logoPermissionRef: optional(300),
      logoShown: z.boolean().default(true),
    })
    .refine((brand) => !brand.mediaId || brand.logoPermissionRef, {
      path: ['logoPermissionRef'],
      error: 'permission_needed',
    }),
  products: z.object({
    ...names,
    ...descriptions,
    categoryId: required(64),
    brandId: orNull(z.string().max(64)).default(null),
    partNumber: orNull(z.string().trim().max(80, { error: 'too_long' })).default(null),
    specifications: z
      .array(z.object({ nameAr: required(80), nameEn: required(80), value: required(120) }))
      .max(40, { error: 'too_many' })
      .default([]),
    mediaId,
  }),
  social: z.object({ label: required(40), url: webAddressSchema }),
} as const;
export type ItemKind = keyof typeof itemInputSchemas;
export const ITEM_KINDS = Object.keys(itemInputSchemas) as ItemKind[];
export type ItemInput<Kind extends ItemKind> = z.output<(typeof itemInputSchemas)[Kind]>;
/** Who may change each list. */
export const ITEM_PERMISSIONS = {
  services: 'content.edit',
  categories: 'content.edit',
  brands: 'content.edit',
  products: 'content.edit',
  social: 'settings.manage',
} as const satisfies Record<ItemKind, Permission>;

export const publishStatusSchema = z.enum(PUBLISH_STATUSES);
export type PublishStatus = z.infer<typeof publishStatusSchema>;
/** "seenAt" is the version that the person opened, so nobody overwrites a newer one unseen. */
export const seenAtSchema = z.iso.datetime();
export const changeStatusSchema = z.object({ status: publishStatusSchema });
export const moveItemSchema = z.object({ direction: z.enum(['up', 'down']) });

const stored = z.object({
  id: z.string(),
  status: publishStatusSchema,
  updatedAt: z.iso.datetime(),
  picture: mediaItemSchema.nullable(),
});
export type StoredItem<Kind extends ItemKind> = z.infer<typeof stored> & {
  values: ItemInput<Kind>;
};
export const storedItemSchema = <Kind extends ItemKind>(kind: Kind): z.ZodType<StoredItem<Kind>> =>
  stored.extend({ values: itemInputSchemas[kind] }) as unknown as z.ZodType<StoredItem<Kind>>;
export const itemPageSchema = <Kind extends ItemKind>(kind: Kind) =>
  z.object({ items: z.array(storedItemSchema(kind)), total: z.number() });

export const ITEM_PAGE_SIZE = 50;
export const itemQuerySchema = z.object({
  q: z.string().trim().max(100).default(''),
  status: publishStatusSchema.optional(),
  /** Products only. */
  categoryId: z.string().max(64).optional(),
  page: z.coerce.number().int().min(1).default(1),
});

// ---- Texts ----

const inBothLanguages = <T extends z.ZodType>(schema: T) => z.object({ ar: schema, en: schema });
type SectionRules = {
  page: 'home' | 'company' | 'privacy';
  key: string;
  fields: readonly string[];
  /** Whether the website can do without it. */
  canHide: boolean;
  /** The website cannot show it without these texts. */
  isRequired: boolean;
  maxLength: number;
};
const home = (key: string, fields: string[] = [], canHide = true): SectionRules => ({
  page: 'home',
  key,
  fields,
  canHide,
  isRequired: true,
  maxLength: 600,
});
/** Every section with texts of its own. The id is also the id of its row. */
export const CONTENT_SECTIONS = {
  'home-products': home('products'),
  'home-services': home('services'),
  'home-brands': home('brands', ['notice']),
  'home-support': home('support', ['body']),
  'home-quote': home('quote', ['title', 'body']),
  'home-profile': home('profile', ['title', 'body']),
  'home-footer': home('footer', ['tagline'], false),
  /** For the company profile and the emails of Phase 09. No approved design shows it on the website. */
  'company-about': {
    page: 'company',
    key: 'about',
    fields: ['overview', 'mission', 'vision'],
    canHide: false,
    isRequired: false,
    maxLength: 2000,
  },
  /** Its page and the link to it appear when the text exists in both languages and is switched on. */
  'privacy-policy': {
    page: 'privacy',
    key: 'policy',
    fields: ['body'],
    canHide: true,
    isRequired: false,
    maxLength: 30_000,
  },
} as const satisfies Record<string, SectionRules>;
export type SectionId = keyof typeof CONTENT_SECTIONS;
export const SECTION_IDS = Object.keys(CONTENT_SECTIONS) as SectionId[];

const sectionTexts = z.record(z.string(), inBothLanguages(z.string()));
export const contentSectionSchema = z.object({
  id: z.enum(SECTION_IDS),
  isVisible: z.boolean(),
  texts: sectionTexts,
  updatedAt: z.iso.datetime(),
});
export type ContentSection = z.infer<typeof contentSectionSchema>;
export const contentSectionsSchema = z.object({ sections: z.array(contentSectionSchema) });

export function sectionInputSchema(id: SectionId) {
  const { fields, isRequired, maxLength, canHide }: SectionRules = CONTENT_SECTIONS[id];
  const value = inBothLanguages(isRequired ? required(maxLength) : optional(maxLength));
  return z
    .object({
      isVisible: z.boolean(),
      texts: z.object(Object.fromEntries(fields.map((field) => [field, value]))),
      seenAt: seenAtSchema,
    })
    .superRefine(({ isVisible, texts }, ctx) => {
      if (!isVisible && !canHide) {
        ctx.addIssue({ code: 'custom', path: ['isVisible'], message: 'invalid' });
      }
      // Half a page is no page
      if (!canHide || !isVisible) return;
      for (const [field, pair] of Object.entries(texts)) {
        for (const language of LANGUAGES) {
          if (pair[language]) continue;
          ctx.addIssue({ code: 'custom', path: ['texts', field, language], message: 'required' });
        }
      }
    });
}

// ---- Texts and pictures of one template ----

/** Places whose picture can be changed. B's motor belongs to its animation, C draws its own. */
export const TEMPLATE_PICTURES: Record<TemplateId, readonly string[]> = {
  a: ['hero'],
  b: ['repair', 'category-variable-frequency-drives'],
  c: [],
};
const sectionOrder = z
  .array(z.enum(ORDERED_SECTIONS))
  .refine(
    (order) => order.length === ORDERED_SECTIONS.length && new Set(order).size === order.length,
    {
      error: 'invalid',
    },
  );
const templateInput = <T extends z.ZodType>(texts: T) =>
  z.object({
    ar: texts,
    en: texts,
    pictures: z.record(z.string(), z.string().max(64).nullable()),
    order: sectionOrder,
  });
export const templateInputSchemas = {
  a: templateInput(presentationTextSchemas.a),
  b: templateInput(presentationTextSchemas.b),
  c: templateInput(presentationTextSchemas.c),
} as const;
/** The dashboard draws the form from the texts themselves, so it knows them only as a tree. */
export type TextTree = string | TextTree[] | { [key: string]: TextTree };
const textTree: z.ZodType<TextTree> = z.lazy(() =>
  z.union([z.string(), z.array(textTree), z.record(z.string(), textTree)]),
);
export const templateContentSchema = z.object({
  id: z.enum(TEMPLATE_IDS),
  ar: z.record(z.string(), textTree),
  en: z.record(z.string(), textTree),
  pictures: z.record(z.string(), mediaItemSchema.nullable()),
  order: z.array(z.enum(ORDERED_SECTIONS)),
  updatedAt: z.iso.datetime(),
});
export type TemplateContent = z.infer<typeof templateContentSchema>;

// ---- Settings ----

export const QUOTE_CURRENCIES = ['EGP', 'USD', 'EUR'] as const;
export const CARD_QR_MODES = ['digital_card', 'linktree'] as const;
export const companyInputSchema = z.object({
  name: required(80),
  fullNameAr: orNull(z.string().trim().max(160, { error: 'too_long' })),
  fullNameEn: required(160),
  phone: orNull(phone),
  whatsapp: orNull(phone),
  email: orNull(emailSchema),
  salesEmail: orNull(emailSchema),
  // Other addresses continue behind it, so nothing may follow the path
  website: orNull(
    webAddressSchema.refine((value) => !/[?#]/.test(value), { error: 'invalid_url' }),
  ),
  addressAr: orNull(z.string().trim().max(300, { error: 'too_long' })),
  addressEn: orNull(z.string().trim().max(300, { error: 'too_long' })),
  logoMediaId: mediaId,
  logoReversedMediaId: mediaId,
  cardQrMode: z.enum(CARD_QR_MODES),
  quoteCurrency: z.enum(QUOTE_CURRENCIES),
  /** Percent with up to two decimals. */
  quoteTaxPercent: z
    .number({ error: 'invalid_number' })
    .min(0, { error: 'invalid_number' })
    .max(100, { error: 'invalid_number' })
    .transform((value) => Math.round(value * 100) / 100),
  quoteValidity: orNull(z.string().trim().max(200, { error: 'too_long' })),
  quotePaymentTerms: orNull(z.string().trim().max(2000, { error: 'too_long' })),
  quoteConditions: orNull(z.string().trim().max(4000, { error: 'too_long' })),
});
export type CompanyInput = z.output<typeof companyInputSchema>;
export const companySchema = z.object({
  values: companyInputSchema,
  logo: mediaItemSchema.nullable(),
  logoReversed: mediaItemSchema.nullable(),
  updatedAt: z.iso.datetime(),
});
export type Company = z.infer<typeof companySchema>;

const seoTexts = z.object({ title: required(120), description: required(320) });
export const seoInputSchema = z.object({ ar: seoTexts, en: seoTexts, mediaId });
export type SeoInput = z.output<typeof seoInputSchema>;
export const seoSchema = z.object({
  values: seoInputSchema,
  picture: mediaItemSchema.nullable(),
  updatedAt: z.iso.datetime(),
});
export type Seo = z.infer<typeof seoSchema>;

// ---- Overview ----

/** Null where the role of the user may not see it. Every number comes from the database. */
export const overviewSchema = z.object({
  requests: z.object({ total: z.number(), new: z.number() }).nullable(),
  profileRequests: z.object({ pending: z.number() }).nullable(),
  quotations: z.object({ total: z.number(), open: z.number(), accepted: z.number() }).nullable(),
  services: z.object({ total: z.number(), published: z.number() }).nullable(),
  categories: z.object({ total: z.number(), published: z.number() }).nullable(),
  pictures: z.object({ total: z.number(), bytes: z.number() }).nullable(),
  website: z.object({ active: z.enum(TEMPLATE_IDS), hasChanges: z.boolean() }).nullable(),
  activity: z
    .array(
      z.object({
        id: z.string(),
        action: z.string(),
        actorName: z.string().nullable(),
        summary: z.string(),
        createdAt: z.iso.datetime(),
      }),
    )
    .nullable(),
});
export type Overview = z.infer<typeof overviewSchema>;
