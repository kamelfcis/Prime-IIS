import { z } from 'zod';
import { emailSchema } from './accounts';
import { optional, orNull, phone, required, seenAtSchema } from './content';
import { mediaItemSchema } from './media';

/** The public address of a digital card, printed in the QR code. */
export const cardPath = (slug: string) => `/card/${slug}`;

export const employeeInputSchema = z.object({
  nameAr: required(80),
  nameEn: required(80),
  titleAr: optional(80),
  titleEn: optional(80),
  phone: orNull(phone).default(null),
  whatsapp: orNull(phone).default(null),
  email: orNull(emailSchema).default(null),
  mediaId: orNull(z.string().max(64)).default(null),
  /** Whether the digital card can be opened. */
  isPublic: z.boolean().default(false),
});
export type EmployeeInput = z.output<typeof employeeInputSchema>;
export const employeeSchema = z.object({
  id: z.string(),
  slug: z.string(),
  /** What the QR code opens. It can be the link page of the company. */
  qrTarget: z.string(),
  updatedAt: z.iso.datetime(),
  photo: mediaItemSchema.nullable(),
  values: employeeInputSchema,
});
export type Employee = z.infer<typeof employeeSchema>;
export const employeesSchema = z.object({ employees: z.array(employeeSchema) });
export const saveEmployeeSchema = employeeInputSchema.extend({ seenAt: seenAtSchema });

const pair = z.object({ ar: z.string(), en: z.string() });
/** Only what is on the card anyway. */
export type DigitalCard = z.infer<typeof digitalCardSchema>;
export const digitalCardSchema = z.object({
  name: pair,
  title: pair,
  phone: z.string().nullable(),
  whatsapp: z.string().nullable(),
  email: z.string().nullable(),
  photo: z.string().nullable(),
  company: z.object({
    name: z.string(),
    website: z.string().nullable(),
    address: z.object({ ar: z.string().nullable(), en: z.string().nullable() }),
  }),
  social: z.array(z.object({ label: z.string(), url: z.string() })),
});
