import type { Language } from '@prime/shared';
import {
  BookOpen,
  Building2,
  ClipboardList,
  FileText,
  FileUser,
  House,
  IdCard,
  Images,
  Inbox,
  LayoutTemplate,
  Package,
  PanelsTopLeft,
  ScrollText,
  SlidersHorizontal,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

export type AdminScreen = {
  /** Address below /admin. */
  path: string;
  icon: LucideIcon;
  label: Record<Language, string>;
  /** The phase that builds this screen. */
  phase: string;
};

type Group = { label: Record<Language, string> | null; screens: AdminScreen[] };

const screen = (
  path: string,
  icon: LucideIcon,
  ar: string,
  en: string,
  phase: string,
): AdminScreen => ({ path, icon, label: { ar, en }, phase });

// Names and order come from the approved prototype. New screens join the group they belong to.
export const ADMIN_NAVIGATION: readonly Group[] = [
  {
    label: null,
    screens: [
      screen('', House, 'الرئيسية', 'Overview', '08'),
      screen('requests', Inbox, 'الطلبات', 'Requests', '09'),
      screen('profile-requests', FileUser, 'طلبات البروفايل', 'Profile requests', '09'),
      screen('quotations', FileText, 'عروض الأسعار', 'Quotations', '09'),
    ],
  },
  {
    label: { ar: 'محتوى الموقع', en: 'Website' },
    screens: [
      screen('content', PanelsTopLeft, 'الصفحات والنصوص', 'Pages and text', '08'),
      screen('templates', LayoutTemplate, 'قوالب الموقع', 'Website templates', '07'),
      screen('services', Wrench, 'الخدمات', 'Services', '08'),
      screen('products', Package, 'المنتجات', 'Products', '08'),
      screen('brands', Building2, 'الماركات', 'Brands', '08'),
      screen('media', Images, 'الصور', 'Pictures', '05'),
    ],
  },
  {
    label: { ar: 'المطبوعات', en: 'Print' },
    screens: [
      screen('cards', IdCard, 'البيزنس كاردز', 'Business cards', '09'),
      screen('profile', BookOpen, 'الكومباني بروفايل', 'Company profile', '09'),
    ],
  },
  {
    label: { ar: 'النظام', en: 'System' },
    screens: [
      screen('users', Users, 'المستخدمون', 'Users', '04'),
      screen('audit', ScrollText, 'سجل العمليات', 'Audit log', '04'),
      screen('settings', SlidersHorizontal, 'الإعدادات', 'Settings', '08'),
    ],
  },
];

export const ADMIN_SCREENS = ADMIN_NAVIGATION.flatMap((group) => group.screens);
export { ClipboardList as PlannedIcon };
