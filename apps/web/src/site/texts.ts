import type { Texts } from '../lib/i18n';

const ar = {
  sections: {
    services: 'الخدمات',
    products: 'المنتجات',
    brands: 'الماركات',
    support: 'الدعم الفني',
    contact: 'التواصل',
  },
  mainNav: 'الرئيسية',
  menu: 'القائمة',
  home: 'PRIME IIS، الصفحة الرئيسية',
  quote: 'اطلب عرض سعر',
  loadFailed: 'تعذّر تحميل الموقع',
  loadFailedBody: 'راجع اتصالك بالإنترنت وحاول مرة أخرى.',
  retry: 'أعد المحاولة',
  loading: 'جارٍ التحميل',
  previewFailed: 'انتهت صلاحية رابط المعاينة. افتح معاينة جديدة من لوحة التحكم.',
  preview: 'معاينة. الزوار لا يرونها.',
  follow: 'تابعنا',
  privacy: 'سياسة الخصوصية',
  whatsapp: 'واتساب',
  pause: 'أوقف حركة الماركات',
  play: 'شغّل حركة الماركات',
  quick: 'تواصل سريع',
};

export type SectionKey = keyof typeof ar.sections;

export const SITE_TEXT: Texts<typeof ar> = {
  ar,
  en: {
    sections: {
      services: 'Services',
      products: 'Products',
      brands: 'Brands',
      support: 'Technical support',
      contact: 'Contact',
    },
    mainNav: 'Main',
    menu: 'Menu',
    home: 'PRIME IIS, homepage',
    quote: 'Request a quotation',
    loadFailed: 'The website could not be loaded',
    loadFailedBody: 'Check your internet connection and try again.',
    retry: 'Try again',
    loading: 'Loading',
    previewFailed: 'This preview link has expired. Open a new preview in the dashboard.',
    preview: 'Preview. Visitors do not see it.',
    follow: 'Follow us',
    privacy: 'Privacy policy',
    whatsapp: 'WhatsApp',
    pause: 'Stop the moving brands',
    play: 'Move the brands',
    quick: 'Quick contact',
  },
};

export const SECTION_KEYS = [
  'services',
  'products',
  'brands',
  'support',
  'contact',
] as const satisfies readonly SectionKey[];
