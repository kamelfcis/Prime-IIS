import { z } from 'zod';
import { emailSchema } from './accounts';
import { optional, seenAtSchema } from './content';
import { PROFILE_REQUEST_STATUSES, PROFILE_VERSION_STATUSES } from './domain';
import { LANGUAGES } from './language';
import { mediaItemSchema } from './media';

/** The address where a customer opens a document. The key is part of it. */
export const documentPath = (token: string) => `/document/${token}`;
export const PROFILE_LINK_DAYS = 14;

const pageId = z.string().regex(/^\d\d$/);
/**
 * What differs from the approved pages. Everything that is not here stays as designed, so a
 * version is small and a new version of the design does not break old ones.
 */
export const profileContentSchema = z.object({
  /** Every page once, in the order of the document. */
  order: z.array(pageId).max(40),
  hidden: z.array(pageId).max(40),
  /** By page and place, such as "03.1". */
  texts: z.record(z.string().max(12), z.string().max(2000)),
  pictures: z.record(z.string().max(12), z.string().max(64)),
});
export type ProfileContent = z.infer<typeof profileContentSchema>;

export const profileVersionSchema = z.object({
  id: z.string(),
  language: z.enum(LANGUAGES),
  version: z.number().int(),
  status: z.enum(PROFILE_VERSION_STATUSES),
  isActive: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type ProfileVersion = z.infer<typeof profileVersionSchema>;
export const profileVersionsSchema = z.object({ versions: z.array(profileVersionSchema) });
export const profileSchema = profileVersionSchema.extend({
  content: profileContentSchema,
  /** What can be changed on each page, with the text that stands there now. */
  pages: z.array(
    z.object({
      id: pageId,
      title: z.string(),
      /** The cover and the back always stay. */
      canHide: z.boolean(),
      texts: z.array(z.object({ key: z.string(), approved: z.string() })),
      pictures: z.array(
        z.object({
          key: z.string(),
          /** The picture of the approved page. */
          approvedId: z.string(),
          picture: mediaItemSchema.nullable(),
        }),
      ),
    }),
  ),
});
export type Profile = z.infer<typeof profileSchema>;
export const createProfileSchema = z.object({ language: z.enum(LANGUAGES) });
export const saveProfileSchema = z.object({ content: profileContentSchema, seenAt: seenAtSchema });
export const previewProfileSchema = z.object({
  content: profileContentSchema,
  page: pageId.optional(),
});
export const approveProfileSchema = z.object({ seenAt: seenAtSchema });

/** The form on the website. */
export const newProfileRequestSchema = z.object({
  email: emailSchema,
  company: optional(160),
  contactName: optional(120),
  language: z.enum(LANGUAGES),
  homepage: z.string().max(500).default(''),
});
export const profileRequestSchema = z.object({
  id: z.string(),
  email: z.string(),
  company: z.string().nullable(),
  contactName: z.string().nullable(),
  language: z.enum(LANGUAGES),
  status: z.enum(PROFILE_REQUEST_STATUSES),
  decidedBy: z.string().nullable(),
  decidedAt: z.iso.datetime().nullable(),
  note: z.string().nullable(),
  /** The newest link, without its key: only the hash is stored. */
  link: z
    .object({
      expiresAt: z.iso.datetime(),
      downloads: z.number().int(),
      maxDownloads: z.number().int(),
      isOpen: z.boolean(),
    })
    .nullable(),
  createdAt: z.iso.datetime(),
});
export type ProfileRequest = z.infer<typeof profileRequestSchema>;
export const PROFILE_REQUEST_PAGE_SIZE = 25;
export const profileRequestPageSchema = z.object({
  requests: z.array(profileRequestSchema),
  total: z.number(),
});
export const profileRequestQuerySchema = z.object({
  q: z.string().trim().max(100).default(''),
  status: z.enum(PROFILE_REQUEST_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
});
export const decideRequestSchema = z.object({ note: optional(500) });
/** Without emails, the link is shown once, right after approving. With them, it is null. */
export const issuedLinkSchema = z.object({
  request: profileRequestSchema,
  url: z.string().nullable(),
});
