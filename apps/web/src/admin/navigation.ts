import type { Language, Permission } from '@prime/shared';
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
  /** Without this right, the menu hides the screen. The API refuses its data either way. */
  permission: Permission | null;
};

type Group = { label: Record<Language, string> | null; screens: AdminScreen[] };

const screen = (
  path: string,
  icon: LucideIcon,
  ar: string,
  en: string,
  phase: string,
  permission: Permission | null = null,
): AdminScreen => ({ path, icon, label: { ar, en }, phase, permission });

// Names and order come from the approved prototype. New screens join the group they belong to.
export const ADMIN_NAVIGATION: readonly Group[] = [
  {
    label: null,
    screens: [
      screen('', House, 'الرئيسية', 'Overview', '08'),
      screen('requests', Inbox, 'الطلبات', 'Requests', '09', 'inquiries.manage'),
      screen(
        'profile-requests',
        FileUser,
        'طلبات البروفايل',
        'Profile requests',
        '09',
        'profiles.approve',
      ),
      screen('quotations', FileText, 'عروض الأسعار', 'Quotations', '09', 'quotations.manage'),
    ],
  },
  {
    label: { ar: 'محتوى الموقع', en: 'Website' },
    screens: [
      screen('content', PanelsTopLeft, 'الصفحات والنصوص', 'Pages and text', '08', 'content.edit'),
      screen(
        'templates',
        LayoutTemplate,
        'قوالب الموقع',
        'Website templates',
        '07',
        // Editors publish their changes here. Only some may switch the template
        'content.publish',
      ),
      screen('services', Wrench, 'الخدمات', 'Services', '08', 'content.edit'),
      screen('products', Package, 'المنتجات', 'Products', '08', 'content.edit'),
      screen('brands', Building2, 'الماركات', 'Brands', '08', 'content.edit'),
      screen('media', Images, 'الصور', 'Pictures', '05', 'media.manage'),
    ],
  },
  {
    label: { ar: 'المطبوعات', en: 'Print' },
    screens: [
      screen('cards', IdCard, 'البيزنس كاردز', 'Business cards', '09', 'employees.manage'),
      screen('profile', BookOpen, 'الكومباني بروفايل', 'Company profile', '09', 'profiles.edit'),
    ],
  },
  {
    label: { ar: 'النظام', en: 'System' },
    screens: [
      screen('users', Users, 'المستخدمون', 'Users', '04', 'users.manage'),
      screen('audit', ScrollText, 'سجل العمليات', 'Audit log', '04', 'audit.read'),
      screen('settings', SlidersHorizontal, 'الإعدادات', 'Settings', '08', 'settings.manage'),
    ],
  },
];

/** The menu of one user. Groups without a screen disappear. */
export const navigationFor = (permissions: readonly Permission[]): Group[] =>
  ADMIN_NAVIGATION.map((group) => ({
    ...group,
    screens: group.screens.filter(
      ({ permission }) => !permission || permissions.includes(permission),
    ),
  })).filter((group) => group.screens.length > 0);

export const ADMIN_SCREENS = ADMIN_NAVIGATION.flatMap((group) => group.screens);
export { ClipboardList as PlannedIcon };
