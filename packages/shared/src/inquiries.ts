import { z } from 'zod';
import { emailSchema } from './accounts';
import { optional, orNull, required } from './content';
import { INQUIRY_NEEDS, INQUIRY_STATUSES, QUOTATION_STATUSES, TEMPLATE_IDS } from './domain';
import { LANGUAGES } from './language';
import { toWesternDigits } from './money';

export type InquiryNeed = (typeof INQUIRY_NEEDS)[number];
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];

/** Visitors may leave out the country code. An Egyptian mobile number gets it here. */
const visitorPhone = z
  .string()
  .transform((value) => toWesternDigits(value).replace(/[\s().-]/g, ''))
  .transform((value) => value.replace(/^00/, '+').replace(/^0(?=1\d{9}$)/, '+20'))
  .pipe(z.string().regex(/^\+?\d{7,15}$/, { error: 'invalid_phone' }));

/** The form on the website. */
export const newInquirySchema = z
  .object({
    need: z.enum(INQUIRY_NEEDS),
    message: required(3000),
    company: optional(160),
    contactName: optional(120),
    phone: orNull(visitorPhone).default(null),
    email: orNull(emailSchema).default(null),
    language: z.enum(LANGUAGES),
    template: z.enum(TEMPLATE_IDS).nullable().default(null),
    /** People do not see this field. Programs that fill in every field do. */
    homepage: z.string().max(500).default(''),
  })
  .refine(({ phone, email }) => phone || email, { path: ['phone'], error: 'contact_needed' });
export type NewInquiry = z.input<typeof newInquirySchema>;
export const inquiryReceiptSchema = z.object({ reference: z.string() });

export const inquiryRowSchema = z.object({
  id: z.string(),
  reference: z.string(),
  need: z.enum(INQUIRY_NEEDS),
  company: z.string(),
  contactName: z.string(),
  message: z.string(),
  status: z.enum(INQUIRY_STATUSES),
  createdAt: z.iso.datetime(),
});
export type InquiryRow = z.infer<typeof inquiryRowSchema>;
export const INQUIRY_PAGE_SIZE = 25;
export const inquiryPageSchema = z.object({
  inquiries: z.array(inquiryRowSchema),
  total: z.number(),
});
export const inquiryQuerySchema = z.object({
  q: z.string().trim().max(100).default(''),
  status: z.enum(INQUIRY_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
});
export const inquirySchema = inquiryRowSchema.extend({
  phone: z.string().nullable(),
  email: z.string().nullable(),
  language: z.enum(LANGUAGES),
  template: z.enum(TEMPLATE_IDS).nullable(),
  notes: z.array(
    z.object({
      id: z.string(),
      authorName: z.string().nullable(),
      body: z.string(),
      createdAt: z.iso.datetime(),
    }),
  ),
  /** Every change of the status, oldest first. */
  history: z.array(
    z.object({
      id: z.string(),
      from: z.enum(INQUIRY_STATUSES),
      to: z.enum(INQUIRY_STATUSES),
      actorName: z.string().nullable(),
      createdAt: z.iso.datetime(),
    }),
  ),
  quotations: z.array(
    z.object({ id: z.string(), reference: z.string(), status: z.enum(QUOTATION_STATUSES) }),
  ),
});
export type Inquiry = z.infer<typeof inquirySchema>;
export const inquiryStatusSchema = z.object({
  status: z.enum(INQUIRY_STATUSES),
  current: z.enum(INQUIRY_STATUSES),
});
export const inquiryNoteSchema = z.object({ body: required(3000) });
