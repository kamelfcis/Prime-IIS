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
  sectionList: 'أقسام الموقع',
  menu: 'القائمة',
  home: 'PRIME IIS، الصفحة الرئيسية',
  quote: 'اطلب عرض سعر',
  tagline: 'حلول كهربائية صناعية للمصانع',
  follow: 'تابعنا',
  whatsapp: 'واتساب',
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
    sectionList: 'On this website',
    menu: 'Menu',
    home: 'PRIME IIS, homepage',
    quote: 'Request a quotation',
    tagline: 'Industrial electrical solutions for factories',
    follow: 'Follow us',
    whatsapp: 'WhatsApp',
  },
};

export const SECTION_KEYS: readonly SectionKey[] = [
  'services',
  'products',
  'brands',
  'support',
  'contact',
];
