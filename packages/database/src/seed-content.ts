import { CONTENT_SECTIONS, LANGUAGES, SECTION_IDS, type Language } from '@prime/shared';
import type * as s from './schema/index';
import { ABOUT_TEXTS, HOME_SEO, PRESENTATIONS, SHARED_TEXTS } from './site-content';

// Texts come from the approved website designs. The client still has to confirm them (M3).
// Unknown contact details stay empty: no placeholders in the database.

/**
 * One fixed time for all seeded rows. An untouched row must never look newer than an edit
 * that someone made in another database.
 */
const SEEDED = { updatedAt: new Date('2026-01-01T00:00:00Z') };
const SEEDED_ROW = { ...SEEDED, createdAt: SEEDED.updatedAt };

export const COMPANY: typeof s.companySettings.$inferInsert = {
  id: 1,
  name: 'PRIME IIS',
  fullNameEn: 'Prime Intelligent Industrial Systems',
  whatsapp: '+201003575885',
  website: 'https://www.primeiis.com',
  ...SEEDED,
};

export const SOCIAL_LINKS: (typeof s.socialLinks.$inferInsert)[] = [
  ['linkedin', 'LinkedIn', 'https://www.linkedin.com/in/prime-iis-9365a6459/'],
  ['instagram', 'Instagram', 'https://instagram.com/primeiis'],
  ['linktree', 'Linktree', 'https://linktr.ee/primeiis'],
].map(([platform = '', label = '', url = ''], position) => ({
  id: `social-${platform}`,
  platform,
  label,
  url,
  position,
  ...SEEDED,
}));

const TEMPLATE_ROWS: (typeof s.websiteTemplateConfigs.$inferInsert)[] = [
  {
    templateId: 'a',
    nameEn: 'Corporate Precision',
    nameAr: 'الدقة المؤسسية',
    descriptionEn: 'Light and direct. Starts with a part number.',
    descriptionAr: 'فاتح ومباشر، ويبدأ برقم القطعة.',
  },
  {
    templateId: 'b',
    nameEn: 'Industrial Cinematic',
    nameAr: 'المشهد الصناعي',
    descriptionEn: 'Dark, with a motor that opens part by part.',
    descriptionAr: 'داكن، وفيه محرك يتفكك قطعة قطعة.',
  },
  {
    templateId: 'c',
    nameEn: 'Engineering Technology',
    nameAr: 'التقنية الهندسية',
    descriptionEn: 'Technical, with a drive frequency control.',
    descriptionAr: 'تقني، وفيه تحكم في تردد مغير السرعة.',
  },
];
export const TEMPLATES = TEMPLATE_ROWS.map((row) => ({
  ...row,
  presentation: PRESENTATIONS[row.templateId],
  ...SEEDED,
}));

export const SECTIONS: (typeof s.contentSections.$inferInsert)[] = SECTION_IDS.map(
  (id, position) => {
    const { page, key } = CONTENT_SECTIONS[id];
    // The policy has no text yet (M6)
    return { id, page, key, position, isVisible: page !== 'privacy', ...SEEDED };
  },
);
const translations = (sectionId: string, field: string, value: Record<Language, string>) =>
  LANGUAGES.map((language) => ({ sectionId, field, language, value: value[language], ...SEEDED }));
export const TRANSLATIONS: (typeof s.contentTranslations.$inferInsert)[] = [
  ...Object.entries(SHARED_TEXTS).flatMap(([name, value]) => {
    const [section = '', field = ''] = name.split('.');
    return translations(`home-${section}`, field, value);
  }),
  ...Object.entries(ABOUT_TEXTS).flatMap(([field, value]) =>
    translations('company-about', field, value),
  ),
];
export const SEO: (typeof s.seoSettings.$inferInsert)[] = LANGUAGES.map((language) => ({
  id: `seo-home-${language}`,
  path: '/',
  language,
  ...HOME_SEO[language],
  ...SEEDED,
}));

type Row = [
  slug: string,
  nameEn: string,
  nameAr: string,
  descriptionEn: string,
  descriptionAr: string,
];

const service =
  (availability: 'core' | 'on_request') =>
  ([slug, nameEn, nameAr, descriptionEn, descriptionAr]: Row) => ({
    id: `service-${slug}`,
    slug,
    nameEn,
    nameAr,
    descriptionEn,
    descriptionAr,
    availability,
    status: 'published' as const,
    ...SEEDED_ROW,
  });

const CORE: Row[] = [
  [
    'spare-parts',
    'Spare parts and equipment supply',
    'توريد قطع الغيار والمعدات',
    'PLCs, drives, motors, breakers, components',
    'أجهزة PLC ومغيرات سرعة ومحركات وقواطع ومكونات',
  ],
  [
    'motor-maintenance',
    'Motor maintenance',
    'صيانة المحركات',
    'Inspection, bearings, windings, testing',
    'فحص ورولمان بلي وملفات واختبار',
  ],
  [
    'drive-repair',
    'Drive maintenance and repair',
    'صيانة وإصلاح مغيرات السرعة',
    'Fault diagnosis, board repair, preventive cleaning',
    'تشخيص الأعطال وإصلاح الكروت وتنظيف وقائي',
  ],
  [
    'annual-maintenance',
    'Annual maintenance contracts',
    'عقود الصيانة السنوية',
    'A visit plan written for your equipment list',
    'خطة زيارات مكتوبة حسب قائمة معداتك',
  ],
];
const ON_REQUEST: Row[] = [
  [
    'technical-assistance',
    'Technical assistance',
    'الدعم الفني',
    'Selection, fault finding and replacement choices',
    'الاختيار وتحديد الأعطال والبدائل',
  ],
  [
    'electrical-commissioning',
    'Electrical commissioning',
    'التشغيل الكهربائي الأولي',
    'Checks and first start of electrical equipment',
    'فحص المعدات وتشغيلها لأول مرة',
  ],
  [
    'plc-modifications',
    'PLC modifications',
    'تعديلات PLC',
    'Changes to existing control programs',
    'تعديل برامج التحكم القائمة',
  ],
  [
    'on-site-training',
    'On-site PLC and drive training',
    'تدريب PLC ومغيرات السرعة بالموقع',
    'Practical sessions for maintenance teams',
    'جلسات عملية لفرق الصيانة',
  ],
  [
    'light-revamping',
    'Light revamping',
    'تحديث محدود للأنظمة',
    'Electrical modernisation of older machines',
    'تحديث كهربائي للماكينات القديمة',
  ],
];
export const SERVICES: (typeof s.services.$inferInsert)[] = [
  ...CORE.map(service('core')),
  ...ON_REQUEST.map(service('on_request')),
].map((row, position) => ({ ...row, position }));

const CATEGORY_ROWS: { row: Row; needsEn: string[]; needsAr: string[] }[] = [
  {
    row: [
      'electrical-motors',
      'Electrical motors',
      'المحركات الكهربائية',
      'Replacement motors, bearings, fans and terminal boxes',
      'محركات بديلة ورولمان بلي ومراوح وعلب توصيل',
    ],
    needsEn: ['Power, voltage and speed', 'Frame size and mounting', 'Photo of the nameplate'],
    needsAr: ['القدرة والجهد والسرعة', 'مقاس الهيكل وطريقة التثبيت', 'صورة لوحة البيانات'],
  },
  {
    row: [
      'variable-frequency-drives',
      'Variable frequency drives',
      'مغيرات السرعة VFD',
      'Drives, keypads, control boards and cooling fans',
      'مغيرات ولوحات تشغيل وكروت تحكم ومراوح تبريد',
    ],
    needsEn: ['Motor power and supply voltage', 'Drive model or fault code', 'Type of load'],
    needsAr: ['قدرة المحرك وجهد التغذية', 'موديل المغير أو كود العطل', 'نوع الحمل'],
  },
  {
    row: [
      'plcs',
      'PLCs',
      'أجهزة التحكم PLC',
      'CPUs, input and output modules, power supplies',
      'وحدات معالجة ومداخل ومخارج ومصادر تغذية',
    ],
    needsEn: ['Part number on the module', 'Input and output count', 'Communication type'],
    needsAr: ['رقم القطعة على الوحدة', 'عدد المداخل والمخارج', 'نوع الاتصال'],
  },
  {
    row: [
      'breakers-and-components',
      'Circuit breakers and components',
      'القواطع والمكونات الكهربائية',
      'Breakers, contactors, relays, sensors and terminals',
      'قواطع وكونتاكتورات وريليهات وحساسات وروزتات',
    ],
    needsEn: ['Rated current and poles', 'Breaking capacity', 'Coil or control voltage'],
    needsAr: ['التيار المقنن وعدد الأقطاب', 'سعة القطع', 'جهد الملف أو التحكم'],
  },
];
export const CATEGORIES: (typeof s.productCategories.$inferInsert)[] = CATEGORY_ROWS.map(
  ({ row: [slug, nameEn, nameAr, descriptionEn, descriptionAr], needsEn, needsAr }, position) => ({
    id: `category-${slug}`,
    slug,
    nameEn,
    nameAr,
    descriptionEn,
    descriptionAr,
    quoteNeedsEn: needsEn,
    quoteNeedsAr: needsAr,
    position,
    status: 'published',
    ...SEEDED_ROW,
  }),
);

/** Names only. A logo needs the brand owner's written permission. */
export const BRANDS: (typeof s.equipmentBrands.$inferInsert)[] = [
  'ABB',
  'Siemens',
  'Schneider Electric',
  'OMRON',
].map((name, position) => ({
  id: `brand-${name.toLowerCase().replaceAll(' ', '-')}`,
  name,
  position,
  status: 'published',
  ...SEEDED_ROW,
}));
