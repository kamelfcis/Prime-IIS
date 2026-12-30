import type { ApiErrorBody, ErrorCode } from '@prime/shared';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';

const STATUS: Record<ErrorCode, number> = {
  bad_request: 400,
  validation_failed: 422,
  origin_not_allowed: 403,
  unauthenticated: 401,
  invalid_credentials: 401,
  too_many_attempts: 429,
  password_change_required: 403,
  forbidden: 403,
  conflict: 409,
  not_found: 404,
  payload_too_large: 413,
  unavailable: 503,
  internal_error: 500,
};

/** An error whose message is safe to show to the caller. */
export class HttpError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly fields?: Record<string, string>,
    readonly more: Pick<ApiErrorBody['error'], 'retryAfterSeconds' | 'uses'> = {},
  ) {
    super(message);
    this.name = 'HttpError';
  }

  get status(): number {
    return STATUS[this.code];
  }
}

function toHttpError(error: unknown): HttpError {
  if (error instanceof HttpError) return error;

  if (error instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of error.issues) fields[issue.path.join('.') || 'body'] ??= issue.message;
    return new HttpError('validation_failed', 'Some fields are not valid', fields);
  }

  // Errors that Express raises while it reads the request
  const status = (error as { status?: unknown } | null)?.status;
  if (status === 413) return new HttpError('payload_too_large', 'The request is too large');
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return new HttpError('bad_request', 'The request could not be read');
  }
  return new HttpError('internal_error', 'Something went wrong');
}

export const notFound: RequestHandler = () => {
  throw new HttpError('not_found', 'This address does not exist');
};

export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  const known = toHttpError(error);
  if (known.status >= 500) req.log.error({ err: error }, 'request failed');

  if (known.more.retryAfterSeconds) res.setHeader('Retry-After', known.more.retryAfterSeconds);
  const body: ApiErrorBody = {
    error: {
      code: known.code,
      message: known.message,
      ...(known.fields ? { fields: known.fields } : {}),
      ...known.more,
      requestId: String(req.id),
    },
  };
  res.status(known.status).json(body);
};
