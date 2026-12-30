import { z } from 'zod';
import { SERVICE_AVAILABILITIES, TEMPLATE_IDS } from './domain';
import { LANGUAGES } from './language';

const text = z.string().trim().min(1, { error: 'required' }).max(600, { error: 'too_long' });
const texts = (...names: string[]) => names;

/** The texts that only one template shows, in one language. Facts about the company are never here. */
export const presentationTextSchemas = {
  a: z.object({
    heroTitle: text,
    heroBody: text,
    partLabel: text,
    partButton: text,
    profileLink: text,
    productsTitle: text,
    productsBody: text,
    servicesTitle: text,
    supplyBody: text,
    supplyPoints: z.array(text).max(8, { error: 'too_many' }),
    repairTitle: text,
    repairBody: text,
    brandsTitle: text,
    supportTitle: text,
  }),
  b: z.object({
    heroTitle: text,
    heroBody: text,
    profileButton: text,
    dragLabel: text,
    /** The five numbered points on the motor, from the fan to the bearings. */
    parts: z.array(z.object({ name: text, body: text, action: text })).length(5),
    statementTitle: text,
    statementBody: text,
    statementNote: text,
    productsTitle: text,
    repairTitle: text,
    repairBody: text,
    brandsTitle: text,
    supportTitle: text,
  }),
  c: z.object({
    heroTitle: text,
    heroBody: text,
    profileButton: text,
    dragLabel: text,
    outputLabel: text,
    speedLabel: text,
    productsTitle: text,
    productsBody: text,
    needsTitle: text,
    servicesTitle: text,
    servicesNote: text,
    processTitle: text,
    processBody: text,
    steps: z.array(text).min(1, { error: 'required' }).max(8, { error: 'too_many' }),
    brandsTitle: text,
  }),
} as const;
export type PresentationTexts = {
  [Id in keyof typeof presentationTextSchemas]: z.infer<(typeof presentationTextSchemas)[Id]>;
};

/** Sections of the homepage below the first screen, which every template shows in its own order. */
export const ORDERED_SECTIONS = [
  'products',
  'services',
  'brands',
  'support',
  'quote',
  'profile',
] as const;
export type OrderedSection = (typeof ORDERED_SECTIONS)[number];
/** As in the approved designs. */
export const APPROVED_ORDER: Record<(typeof TEMPLATE_IDS)[number], OrderedSection[]> = {
  a: ['products', 'services', 'brands', 'support', 'quote', 'profile'],
  b: ['services', 'products', 'brands', 'support', 'quote', 'profile'],
  c: ['products', 'services', 'support', 'brands', 'quote', 'profile'],
};
const orderOf = (id: keyof typeof APPROVED_ORDER) =>
  z.array(z.enum(ORDERED_SECTIONS)).default(APPROVED_ORDER[id]);

const presentationOf = <T extends z.ZodType>(schema: T, order: ReturnType<typeof orderOf>) =>
  z.object({
    ar: schema,
    en: schema,
    /** Pictures of this template by the place where they appear: place to picture id. */
    pictures: z.record(z.string(), z.string()).default({}),
    /** The steps of B's motor that opens, as picture ids in order. */
    frames: z.array(z.string()).default([]),
    order,
  });
/** What website_template_configs.presentation holds. */
export const presentationSchemas = {
  a: presentationOf(presentationTextSchemas.a, orderOf('a')),
  b: presentationOf(presentationTextSchemas.b, orderOf('b')),
  c: presentationOf(presentationTextSchemas.c, orderOf('c')),
} as const;

/** Sections of the homepage and the shared texts in each. All three templates show the same ones. */
export const HOME_SECTIONS = {
  products: texts(),
  services: texts(),
  brands: texts('notice'),
  support: texts('body'),
  quote: texts('title', 'body'),
  profile: texts('title', 'body'),
  footer: texts('tagline'),
} as const;
export type HomeSection = keyof typeof HOME_SECTIONS;
export const HOME_SECTION_KEYS = Object.keys(HOME_SECTIONS) as HomeSection[];

export const sitePictureSchema = z.object({
  url: z.string(),
  alt: z.string(),
  width: z.number().nullable(),
  height: z.number().nullable(),
  sources: z.array(z.object({ width: z.number(), url: z.string() })),
});
export type SitePicture = z.infer<typeof sitePictureSchema>;
const picture = sitePictureSchema.nullable();

const common = z.object({
  language: z.enum(LANGUAGES),
  company: z.object({
    name: z.string(),
    fullName: z.string(),
    phone: z.string().nullable(),
    whatsapp: z.string().nullable(),
    email: z.string().nullable(),
    salesEmail: z.string().nullable(),
    address: z.string().nullable(),
    website: z.string().nullable(),
    logo: picture,
    logoReversed: picture,
  }),
  services: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      description: z.string(),
      availability: z.enum(SERVICE_AVAILABILITIES),
      picture,
    }),
  ),
  categories: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      description: z.string(),
      quoteNeeds: z.array(z.string()),
      picture,
    }),
  ),
  brands: z.array(
    // Older publications have no logos, privacy policy or picture for social networks
    z.object({ id: z.string(), name: z.string(), logo: picture.default(null) }),
  ),
  social: z.array(z.object({ platform: z.string(), label: z.string(), url: z.string() })),
  /** Shared texts by "section.field". */
  texts: z.record(z.string(), z.string()),
  hiddenSections: z.array(z.string()),
  seo: z.object({
    title: z.string(),
    description: z.string(),
    picture: picture.default(null),
  }),
  privacy: z.string().nullable().default(null),
  pictures: z.record(z.string(), sitePictureSchema),
  frames: z.array(sitePictureSchema),
});

/** Everything a template needs to draw the website in one language. Templates never call the API. */
export const siteSnapshotSchema = z.discriminatedUnion('template', [
  common.extend({
    template: z.literal('a'),
    presentation: presentationTextSchemas.a,
    sectionOrder: orderOf('a'),
  }),
  common.extend({
    template: z.literal('b'),
    presentation: presentationTextSchemas.b,
    sectionOrder: orderOf('b'),
  }),
  common.extend({
    template: z.literal('c'),
    presentation: presentationTextSchemas.c,
    sectionOrder: orderOf('c'),
  }),
]);
export type SiteSnapshot = z.infer<typeof siteSnapshotSchema>;
export type SiteOf<Id extends SiteSnapshot['template']> = Extract<SiteSnapshot, { template: Id }>;

export const siteQuerySchema = z.object({ language: z.enum(LANGUAGES) });
export const sitePreviewQuerySchema = siteQuerySchema.extend({ token: z.string().max(400) });

const [inA, inB, inC] = siteSnapshotSchema.options;
const inAllTemplates = z.object({ a: inA, b: inB, c: inC });
/** One publication: the whole website in both languages and every template, ready to draw. */
export const publishedContentSchema = z.object({ ar: inAllTemplates, en: inAllTemplates });
export type PublishedContent = z.infer<typeof publishedContentSchema>;

const templateId = z.enum(TEMPLATE_IDS);
/** "current" is what the person saw as active, so two people cannot overwrite each other unseen. */
export const switchTemplateSchema = z.object({ template: templateId, current: templateId });
export const restoreTemplateSchema = z.object({ current: templateId });
export const createPreviewSchema = z.object({
  template: templateId,
  /** With the edits that nobody published yet. */
  draft: z.boolean().default(false),
});
export const previewLinkSchema = z.object({ token: z.string(), expiresAt: z.string() });
export type PreviewLink = z.infer<typeof previewLinkSchema>;

/** What the dashboard shows about the website as a whole. */
export const websiteStatusSchema = z.object({
  active: templateId,
  /** The one that was active before, for "restore". */
  previous: templateId.nullable(),
  templates: z.array(
    z.object({
      id: templateId,
      nameAr: z.string(),
      nameEn: z.string(),
      descriptionAr: z.string(),
      descriptionEn: z.string(),
    }),
  ),
  history: z.array(
    z.object({
      id: z.string(),
      from: templateId.nullable(),
      to: templateId,
      reason: z.enum(['activate', 'restore']),
      actorName: z.string().nullable(),
      at: z.string(),
    }),
  ),
  publishedAt: z.string().nullable(),
  /** Something was edited after the last publication. */
  hasChanges: z.boolean(),
  /** False while visitors still see the version before. It repairs itself. */
  isLive: z.boolean(),
});
export type WebsiteStatus = z.infer<typeof websiteStatusSchema>;
