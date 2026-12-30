import { z } from 'zod';
import { emailSchema } from './accounts';
import { optional, orNull, phone, QUOTE_CURRENCIES, required, seenAtSchema } from './content';
import { QUOTATION_STATUSES } from './domain';
import { LANGUAGES } from './language';
import { calculateTotals, MAX_AMOUNT_MINOR, parseDecimal, toWesternDigits } from './money';

export type QuotationStatus = (typeof QUOTATION_STATUSES)[number];
/** Which status may follow. "draft" ends by issuing, which is a step of its own. */
export const NEXT_QUOTATION_STATUSES: Record<QuotationStatus, readonly QuotationStatus[]> = {
  draft: [],
  issued: ['sent', 'accepted', 'declined', 'expired', 'cancelled'],
  sent: ['accepted', 'declined', 'expired', 'cancelled'],
  accepted: ['cancelled'],
  declined: [],
  expired: [],
  cancelled: [],
};

/** A number as it was typed, so that nothing is rounded on the way. */
const decimal = (digits: number, max: number, min = 0) =>
  z.string().transform((text, context) => {
    const value = parseDecimal(text, digits);
    if (value !== null && value >= min && value <= max) return value;
    context.addIssue({ code: 'custom', message: text.trim() ? 'invalid_amount' : 'required' });
    return z.NEVER;
  });
const percent = z.string().transform((text, context) => {
  const value = parseDecimal(text.trim() || '0', 2);
  if (value !== null && value <= 10_000) return value;
  context.addIssue({ code: 'custom', message: 'invalid_number' });
  return z.NEVER;
});
const date = z.iso.date({ error: 'invalid_date' });

/** The fields of the form. Names say what they hold after reading, such as "quantityMilli". */
export const quotationInputSchema = z
  .object({
    language: z.enum(LANGUAGES),
    customerCompany: required(160),
    customerContact: orNull(z.string().trim().max(120, { error: 'too_long' })),
    customerPhone: orNull(phone),
    customerEmail: orNull(emailSchema),
    customerAddress: orNull(z.string().trim().max(300, { error: 'too_long' })),
    currency: z.enum(QUOTE_CURRENCIES),
    discount: percent,
    tax: percent,
    validUntil: orNull(date),
    leadTime: orNull(z.string().trim().max(200, { error: 'too_long' })),
    paymentTerms: orNull(z.string().trim().max(2000, { error: 'too_long' })),
    conditions: orNull(z.string().trim().max(4000, { error: 'too_long' })),
    items: z
      .array(
        z.object({
          description: required(500),
          partNumber: optional(80),
          quantity: decimal(3, 1_000_000_000, 1),
          unitPrice: decimal(2, MAX_AMOUNT_MINOR),
        }),
      )
      .max(100, { error: 'too_many' }),
  })
  .superRefine((quotation, context) => {
    const { subtotalMinor, totalMinor } = totalsOf(quotation);
    if (Math.max(subtotalMinor, totalMinor) > MAX_AMOUNT_MINOR) {
      context.addIssue({ code: 'custom', path: ['items'], message: 'total_too_large' });
    }
  });
export type QuotationForm = z.input<typeof quotationInputSchema>;
export type QuotationInput = z.output<typeof quotationInputSchema>;

export const totalsOf = ({
  items,
  discount,
  tax,
}: Pick<QuotationInput, 'items' | 'discount' | 'tax'>) =>
  calculateTotals(
    items.map(({ quantity, unitPrice }) => ({
      quantityMilli: quantity,
      unitPriceMinor: unitPrice,
    })),
    discount,
    tax,
  );

const UNITS: [RegExp, number][] = [
  [/^(days?|يوم|يوما|يومًا|أيام|ايام)$/i, 1],
  [/^(weeks?|أسبوع|اسبوع|أسابيع|اسابيع)$/i, 7],
];
/** "15 days" or "٢ أسبوع" as days. Null for anything else, because a guess would end up on paper. */
export function readValidity(text: string | null): number | null {
  const [, amount = '', unit = ''] =
    /^(\d{1,3})\s*(\S+)$/.exec(toWesternDigits(text ?? '').trim()) ?? [];
  const days = Number(amount) * (UNITS.find(([pattern]) => pattern.test(unit))?.[1] ?? 0);
  return days >= 1 && days <= 365 ? days : null;
}

const status = z.enum(QUOTATION_STATUSES);
export const quotationRowSchema = z.object({
  id: z.string(),
  reference: z.string(),
  customerCompany: z.string(),
  currency: z.string(),
  totalMinor: z.number().int(),
  issueDate: z.string().nullable(),
  status,
  createdAt: z.iso.datetime(),
});
export type QuotationRow = z.infer<typeof quotationRowSchema>;
export const quotationPageSchema = z.object({
  quotations: z.array(quotationRowSchema),
  total: z.number(),
});
export const QUOTATION_PAGE_SIZE = 25;
export const quotationQuerySchema = z.object({
  q: z.string().trim().max(100).default(''),
  status: status.optional(),
  page: z.coerce.number().int().min(1).default(1),
});

const amounts = z.object({
  subtotalMinor: z.number().int(),
  discountMinor: z.number().int(),
  taxMinor: z.number().int(),
  totalMinor: z.number().int(),
});
export const quotationSchema = z.object({
  id: z.string(),
  reference: z.string(),
  status,
  updatedAt: z.iso.datetime(),
  issueDate: z.string().nullable(),
  inquiryId: z.string().nullable(),
  revisionOf: z.object({ id: z.string(), reference: z.string() }).nullable(),
  /** As the form shows it. */
  values: z.custom<QuotationForm>((value) => typeof value === 'object' && value !== null),
  totals: amounts,
  history: z.array(
    z.object({
      id: z.string(),
      from: status.nullable(),
      to: status,
      actorName: z.string().nullable(),
      note: z.string().nullable(),
      createdAt: z.iso.datetime(),
    }),
  ),
});
export type Quotation = z.infer<typeof quotationSchema>;

export const createQuotationSchema = z.object({ inquiryId: z.string().max(64).optional() });
export const issueQuotationSchema = z.object({ seenAt: seenAtSchema });
export const quotationStatusSchema = z.object({
  status,
  /** As shown to the person, so two people cannot decide differently at once. */
  current: status,
  note: optional(500),
});
export const quotationPreviewSchema = z.object({ html: z.string() });
