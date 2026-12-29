import { apiErrorSchema, type ErrorCode } from '@prime/shared';
import type { z } from 'zod';

const BASE_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode | 'unreachable' | 'unexpected_answer',
    message: string,
    readonly requestId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Calls the API and checks that the answer has the expected shape. */
export async function api<T>(
  path: string,
  schema: z.ZodType<T>,
  init: RequestInit = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, { credentials: 'include', ...init });
  } catch (cause) {
    if (init.signal?.aborted) throw cause;
    throw new ApiError('unreachable', 'The API cannot be reached');
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const known = apiErrorSchema.safeParse(body);
    if (known.success) {
      const { code, message, requestId } = known.data.error;
      throw new ApiError(code, message, requestId);
    }
    throw new ApiError('unexpected_answer', `The API answered with status ${response.status}`);
  }
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new ApiError('unexpected_answer', 'The API answer has an unexpected shape');
  }
  return result.data;
}
