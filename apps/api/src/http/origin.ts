import type { RequestHandler } from 'express';
import { HttpError } from './errors';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Refuses changes that a page on another site sends. Requests without an Origin are not from a browser page. */
export function checkOrigin(allowed: readonly string[]): RequestHandler {
  const origins = new Set(allowed);
  return (req, _res, next) => {
    const { origin } = req.headers;
    if (!SAFE_METHODS.has(req.method) && origin !== undefined && !origins.has(origin)) {
      throw new HttpError('origin_not_allowed', 'This website may not send requests here');
    }
    next();
  };
}
