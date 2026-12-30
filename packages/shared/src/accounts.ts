import { z } from 'zod';
import { LANGUAGES } from './language';
import { PERMISSION_KEYS, ROLE_KEYS } from './permissions';

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email({ error: 'invalid' }));
const nameSchema = z.string().trim().min(2, { error: 'too_short' }).max(80, { error: 'too_long' });
/** Only a size limit. The rules for new passwords are in passwordProblem. */
const typedPassword = z.string().min(1, { error: 'required' }).max(200, { error: 'too_long' });

export const loginSchema = z.object({ email: emailSchema, password: typedPassword });
export const changePasswordSchema = z.object({
  currentPassword: typedPassword,
  newPassword: z.string(),
});

export const SIDEBAR_STATES = ['expanded', 'collapsed'] as const;
export type SidebarState = (typeof SIDEBAR_STATES)[number];
export const preferencesSchema = z.object({
  language: z.enum(LANGUAGES).optional(),
  sidebar: z.enum(SIDEBAR_STATES).optional(),
});
export type Preferences = z.infer<typeof preferencesSchema>;

/** The signed-in user. */
export const meSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string(),
  role: z.enum(ROLE_KEYS),
  permissions: z.array(z.enum(PERMISSION_KEYS)),
  language: z.enum(LANGUAGES),
  sidebar: z.enum(SIDEBAR_STATES),
  /** The password came from someone else. Nothing else works until it is changed. */
  mustChangePassword: z.boolean(),
});
export type Me = z.infer<typeof meSchema>;

export const USER_STATUSES = ['active', 'disabled'] as const;
export const userSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string(),
  role: z.enum(ROLE_KEYS),
  status: z.enum(USER_STATUSES),
  mustChangePassword: z.boolean(),
  lastLoginAt: z.iso.datetime().nullable(),
});
export type User = z.infer<typeof userSchema>;
export const usersSchema = z.object({ users: z.array(userSchema) });

export const createUserSchema = z.object({
  email: emailSchema,
  name: nameSchema,
  role: z.enum(ROLE_KEYS),
});
export const updateUserSchema = z
  .object({ name: nameSchema, role: z.enum(ROLE_KEYS), status: z.enum(USER_STATUSES) })
  .partial();
export type UserChanges = z.infer<typeof updateUserSchema>;
/** The password is in this one answer and nowhere else. */
export const temporaryPasswordSchema = z.object({
  user: userSchema,
  temporaryPassword: z.string(),
});
export type TemporaryPassword = z.infer<typeof temporaryPasswordSchema>;

export const AUDIT_ACTIONS = [
  'auth.login',
  'auth.login_failed',
  'auth.login_limited',
  'auth.logout',
  'auth.password_changed',
  'user.created',
  'user.updated',
  'user.password_reset',
  'media.uploaded',
  'media.updated',
  'media.replaced',
  'media.deleted',
  'document.opened',
  'template.activated',
  'template.restored',
  'website.published',
  'content.created',
  'content.updated',
  'content.deleted',
  'settings.updated',
  'profile.created',
  'profile.updated',
  'profile.deleted',
  'profile.approved',
  'profile.activated',
  'profile_request.approved',
  'profile_request.rejected',
  'profile_request.link',
  'email.queued',
  'employee.created',
  'employee.updated',
  'employee.deleted',
  'inquiry.status',
  'quotation.created',
  'quotation.updated',
  'quotation.deleted',
  'quotation.issued',
  'quotation.status',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const auditQuerySchema = z.object({
  before: z.string().max(40).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  action: z.enum(AUDIT_ACTIONS).optional(),
});
export const auditPageSchema = z.object({
  entries: z.array(
    z.object({
      id: z.string(),
      action: z.string(),
      actorName: z.string().nullable(),
      /** Who or what it was done to, in the user's own words. */
      summary: z.string(),
      changes: z.record(z.string(), z.unknown()).nullable(),
      createdAt: z.iso.datetime(),
    }),
  ),
  /** Send as "before" to get older entries. */
  next: z.string().nullable(),
});
export type AuditPage = z.infer<typeof auditPageSchema>;
export type AuditEntry = AuditPage['entries'][number];
