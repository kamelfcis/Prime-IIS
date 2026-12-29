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

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Calls the API and checks that the answer has the expected shape. */
export async function api<T>(
  path: string,
  schema: z.ZodType<T>,
  init: RequestInit = {},
): Promise<T> {
  let response: Response;
  let text: string;
  try {
    response = await fetch(`${BASE_URL}${path}`, { credentials: 'include', ...init });
    text = await response.text();
  } catch (cause) {
    if (init.signal?.aborted) throw cause;
    throw new ApiError('unreachable', 'The API cannot be reached');
  }
  const body = parseJson(text);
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
