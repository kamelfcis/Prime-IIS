/** Everything a dashboard user can be allowed to do. The API checks these, not role names. */
export const PERMISSIONS = {
  'users.manage': 'Create users, change roles and disable accounts',
  'settings.manage': 'Change company settings, social links and SEO',
  'templates.activate': 'Activate and restore website templates',
  'content.edit': 'Edit website text, services, products and brands',
  'content.publish': 'Publish website changes',
  'media.manage': 'Upload, replace and delete pictures',
  'inquiries.manage': 'Read and answer customer requests',
  'profiles.edit': 'Edit the company profile and its versions',
  'profiles.approve': 'Approve or reject company profile requests',
  'quotations.manage': 'Create, issue and send quotations',
  'employees.manage': 'Manage employees and business cards',
  'audit.read': 'Read the audit log',
} as const;
export type Permission = keyof typeof PERMISSIONS;
export const PERMISSION_KEYS = Object.keys(PERMISSIONS) as Permission[];

export const ROLE_KEYS = ['owner', 'manager', 'sales', 'editor'] as const;
export type RoleKey = (typeof ROLE_KEYS)[number];
export const ROLES: Record<
  RoleKey,
  { nameEn: string; nameAr: string; permissions: readonly Permission[] }
> = {
  owner: { nameEn: 'Owner', nameAr: 'المالك', permissions: PERMISSION_KEYS },
  manager: {
    nameEn: 'Manager',
    nameAr: 'مدير',
    permissions: PERMISSION_KEYS.filter((key) => key !== 'users.manage'),
  },
  sales: {
    nameEn: 'Sales',
    nameAr: 'مبيعات',
    permissions: ['inquiries.manage', 'quotations.manage'],
  },
  editor: {
    nameEn: 'Editor',
    nameAr: 'محرر محتوى',
    permissions: ['content.edit', 'content.publish', 'media.manage'],
  },
};
