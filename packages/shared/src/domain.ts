/** Fixed value lists. The database refuses anything else. */
export const TEMPLATE_IDS = ['a', 'b', 'c'] as const;
export type TemplateId = (typeof TEMPLATE_IDS)[number];

export const PUBLISH_STATUSES = ['draft', 'published'] as const;
export const SERVICE_AVAILABILITIES = ['core', 'on_request'] as const;
export const INQUIRY_NEEDS = [
  'part',
  'motor_repair',
  'drive_repair',
  'contract',
  'support',
] as const;
export const INQUIRY_STATUSES = ['new', 'in_progress', 'quoted', 'closed', 'spam'] as const;
export const PROFILE_REQUEST_STATUSES = ['pending', 'approved', 'rejected'] as const;
export const PROFILE_VERSION_STATUSES = ['draft', 'approved', 'archived'] as const;
export const QUOTATION_STATUSES = [
  'draft',
  'issued',
  'sent',
  'accepted',
  'declined',
  'expired',
  'cancelled',
] as const;
