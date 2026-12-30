import { z } from 'zod';
import { emailSchema } from './accounts';
import { optional, required } from './content';

export const EMAIL_STATUSES = [
  'queued',
  'sending',
  'sent',
  'delivered',
  'bounced',
  'failed',
] as const;
export const EMAIL_TEMPLATES = [
  /** To the team: a new request from the website. */
  'inquiry.new',
  /** To the customer: an answer that someone wrote in the dashboard. */
  'inquiry.reply',
  /** To the customer: the quotation, with the PDF attached. */
  'quotation',
  /** To the team: someone asks for the company profile. */
  'profile_request.new',
  /** To the customer: the link to the company profile. */
  'profile',
] as const;
export type EmailTemplate = (typeof EMAIL_TEMPLATES)[number];

export const emailEntrySchema = z.object({
  id: z.string(),
  template: z.string(),
  recipient: z.string(),
  subject: z.string(),
  status: z.enum(EMAIL_STATUSES),
  attempts: z.number().int(),
  /** A code, never a text from outside. */
  error: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export type EmailEntry = z.infer<typeof emailEntrySchema>;
export const emailsSchema = z.object({
  /** Whether the server can send at all. */
  isReady: z.boolean(),
  emails: z.array(emailEntrySchema),
});
/** What can have emails of its own. */
export const emailOwnerSchema = z.object({
  type: z.enum(['quotations', 'inquiries', 'profile_requests']),
  id: z.string().max(64),
});
export const emailPreviewSchema = z.object({
  subject: z.string(),
  html: z.string(),
  attachment: z.string().nullable(),
  /** The standard text, to start from. */
  message: z.string().optional(),
});

const written = {
  /** Made by the form once. Pressing the button twice cannot send twice. */
  key: z.string().regex(/^[\w-]{8,64}$/),
};
export const sendQuotationSchema = z.object({
  ...written,
  to: emailSchema,
  /** Instead of the standard text. */
  message: optional(3000),
});
export const previewEmailSchema = z.object({ message: optional(3000) });
export const replySchema = z.object({ ...written, message: required(5000) });
