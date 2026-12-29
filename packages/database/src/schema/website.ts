import { LANGUAGES, TEMPLATE_IDS } from '@prime/shared';
import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  unique,
} from 'drizzle-orm/sqlite-core';
import {
  flag,
  id,
  isBasisPoints,
  isFlag,
  isJson,
  json,
  now,
  oneOf,
  updatedAt,
  type JsonObject,
} from './columns';
import { userRef } from './identity';
import { mediaRef } from './media';

const QR_MODES = ['linktree', 'digital_card'] as const;
const ACTIVATION_REASONS = ['activate', 'restore'] as const;

/** One row. */
export const companySettings = sqliteTable(
  'company_settings',
  {
    id: integer('id').primaryKey(),
    name: text('name').notNull(),
    fullNameEn: text('full_name_en').notNull(),
    fullNameAr: text('full_name_ar'),
    phone: text('phone'),
    whatsapp: text('whatsapp'),
    email: text('email'),
    salesEmail: text('sales_email'),
    website: text('website'),
    addressEn: text('address_en'),
    addressAr: text('address_ar'),
    logoMediaId: mediaRef('logo_media_id'),
    logoReversedMediaId: mediaRef('logo_reversed_media_id'),
    cardQrMode: text('card_qr_mode', { enum: QR_MODES }).notNull().default('digital_card'),
    quoteCurrency: text('quote_currency').notNull().default('EGP'),
    /** Basis points: 1400 is 14%. Each quotation can change it. */
    quoteTaxBp: integer('quote_tax_bp').notNull().default(1400),
    quoteValidity: text('quote_validity'),
    quotePaymentTerms: text('quote_payment_terms'),
    quoteConditions: text('quote_conditions'),
    updatedAt: updatedAt(),
  },
  (t) => [
    check('ck_company_single', sql`${t.id} = 1`),
    oneOf('ck_company_qr', t.cardQrMode, QR_MODES),
    check('ck_company_currency', sql`length(${t.quoteCurrency}) = 3`),
    isBasisPoints('ck_company_tax', t.quoteTaxBp),
  ],
);

export const socialLinks = sqliteTable(
  'social_links',
  {
    id: id(),
    platform: text('platform').notNull().unique(),
    url: text('url').notNull(),
    label: text('label').notNull(),
    position: integer('position').notNull().default(0),
    isVisible: flag('is_visible').notNull().default(true),
    updatedAt: updatedAt(),
  },
  (t) => [isFlag('ck_social_visible', t.isVisible)],
);

export const websiteTemplateConfigs = sqliteTable(
  'website_template_configs',
  {
    templateId: text('template_id', { enum: TEMPLATE_IDS }).primaryKey(),
    nameEn: text('name_en').notNull(),
    nameAr: text('name_ar').notNull(),
    descriptionEn: text('description_en').notNull(),
    descriptionAr: text('description_ar').notNull(),
    thumbnailMediaId: mediaRef('thumbnail_media_id'),
    /** Texts and pictures that only this template uses. */
    presentation: json<JsonObject>('presentation').notNull().default({}),
    updatedAt: updatedAt(),
  },
  (t) => [
    oneOf('ck_template_id', t.templateId, TEMPLATE_IDS),
    isJson('ck_template_presentation', t.presentation),
  ],
);

/** The complete public content at the moment of publishing. */
export const publishedSnapshots = sqliteTable(
  'published_snapshots',
  {
    revision: integer('revision').primaryKey({ autoIncrement: true }),
    content: json<JsonObject>('content').notNull(),
    contentSha256: text('content_sha256').notNull(),
    publishedBy: userRef('published_by'),
    publishedAt: now('published_at'),
  },
  (t) => [isJson('ck_snapshot_content', t.content)],
);

/** One row. */
export const websiteSettings = sqliteTable(
  'website_settings',
  {
    id: integer('id').primaryKey(),
    activeTemplateId: text('active_template_id', { enum: TEMPLATE_IDS })
      .notNull()
      .references(() => websiteTemplateConfigs.templateId, { onDelete: 'restrict' }),
    publishedRevision: integer('published_revision').references(() => publishedSnapshots.revision, {
      onDelete: 'restrict',
    }),
    renderVersion: integer('render_version').notNull().default(0),
    defaultLanguage: text('default_language', { enum: LANGUAGES }).notNull().default('ar'),
    updatedAt: updatedAt(),
  },
  (t) => [
    check('ck_website_single', sql`${t.id} = 1`),
    oneOf('ck_website_language', t.defaultLanguage, LANGUAGES),
  ],
);

export const templateActivations = sqliteTable(
  'template_activations',
  {
    id: id(),
    fromTemplateId: text('from_template_id', { enum: TEMPLATE_IDS }).references(
      () => websiteTemplateConfigs.templateId,
    ),
    toTemplateId: text('to_template_id', { enum: TEMPLATE_IDS })
      .notNull()
      .references(() => websiteTemplateConfigs.templateId),
    reason: text('reason', { enum: ACTIVATION_REASONS }).notNull(),
    activatedBy: userRef('activated_by'),
    activatedAt: now('activated_at'),
  },
  (t) => [
    index('ix_activation_time').on(t.activatedAt),
    oneOf('ck_activation_reason', t.reason, ACTIVATION_REASONS),
  ],
);

export const contentSections = sqliteTable(
  'content_sections',
  {
    id: id(),
    page: text('page').notNull(),
    key: text('key').notNull(),
    position: integer('position').notNull(),
    isVisible: flag('is_visible').notNull().default(true),
    mediaId: mediaRef('media_id'),
    updatedAt: updatedAt(),
  },
  (t) => [unique('ux_section_key').on(t.page, t.key), isFlag('ck_section_visible', t.isVisible)],
);

export const contentTranslations = sqliteTable(
  'content_translations',
  {
    sectionId: text('section_id')
      .notNull()
      .references(() => contentSections.id, { onDelete: 'cascade' }),
    field: text('field').notNull(),
    language: text('language', { enum: LANGUAGES }).notNull(),
    value: text('value').notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ columns: [t.sectionId, t.field, t.language] }),
    oneOf('ck_translation_language', t.language, LANGUAGES),
  ],
);

export const seoSettings = sqliteTable(
  'seo_settings',
  {
    id: id(),
    path: text('path').notNull(),
    language: text('language', { enum: LANGUAGES }).notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    ogMediaId: mediaRef('og_media_id'),
    noindex: flag('noindex').notNull().default(false),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('ux_seo_path').on(t.path, t.language),
    oneOf('ck_seo_language', t.language, LANGUAGES),
    isFlag('ck_seo_noindex', t.noindex),
  ],
);
