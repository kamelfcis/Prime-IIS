import type { Texts } from '../lib/i18n';

const ar = {
  dashboard: 'لوحة التحكم',
  menu: 'القائمة',
  collapse: 'صغّر القائمة',
  expand: 'وسّع القائمة',
  navigation: 'لوحة التحكم',
  planned: 'الشاشة دي لسه ما اتبنتش',
  plannedBody: (phase: string) => `هتتبني في المرحلة ${phase}.`,
  status: 'حالة النظام',
  checking: 'جارٍ فحص الاتصال بالـ API…',
  apiUp: (version: string) => `الـ API يعمل، إصدار ${version}`,
  apiDown: 'تعذّر الوصول إلى الـ API',
};

export const ADMIN_TEXT: Texts<typeof ar> = {
  ar,
  en: {
    dashboard: 'Dashboard',
    menu: 'Menu',
    collapse: 'Collapse menu',
    expand: 'Expand menu',
    navigation: 'Dashboard',
    planned: 'This screen is not built yet',
    plannedBody: (phase) => `It arrives in Phase ${phase}.`,
    status: 'System status',
    checking: 'Checking the connection to the API…',
    apiUp: (version) => `The API is running, version ${version}`,
    apiDown: 'The API cannot be reached',
  },
};
