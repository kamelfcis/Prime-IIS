import { z } from 'zod';
import { mediaUseSchema } from './media';

export const ERROR_CODES = [
  'bad_request',
  'validation_failed',
  'origin_not_allowed',
  'unauthenticated',
  'invalid_credentials',
  'too_many_attempts',
  'password_change_required',
  'forbidden',
  'conflict',
  'not_found',
  'payload_too_large',
  'unavailable',
  'internal_error',
] as const;

/** Sent with every change. A plain form on another site cannot add it. */
export const CLIENT_HEADER = 'X-Prime-Client';

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.enum(ERROR_CODES),
    message: z.string(),
    /** Field path to message, for forms. */
    fields: z.record(z.string(), z.string()).optional(),
    retryAfterSeconds: z.number().optional(),
    /** Where a picture is used, when that is the reason. */
    uses: z.array(mediaUseSchema).optional(),
    requestId: z.string(),
  }),
});
export type ApiErrorBody = z.infer<typeof apiErrorSchema>;
export type ErrorCode = (typeof ERROR_CODES)[number];

export const healthSchema = z.object({
  status: z.literal('ok'),
  version: z.string(),
  uptimeSeconds: z.number().int().nonnegative(),
});
export type Health = z.infer<typeof healthSchema>;

export const readinessSchema = z.object({
  status: z.enum(['ready', 'not_ready']),
  checks: z.record(z.string(), z.enum(['ok', 'failed'])),
});
export type Readiness = z.infer<typeof readinessSchema>;
