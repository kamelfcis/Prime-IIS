import { HttpError } from './errors';

/**
 * Limits how often one address may use a public form. The counts live in memory: one server runs,
 * and starting it again only forgives a few minutes.
 */
export function createLimiter({ max, windowMs }: { max: number; windowMs: number }) {
  let uses = new Map<string, number[]>();
  return function use(who: string): void {
    const now = Date.now();
    const recent = (uses.get(who) ?? []).filter((time) => now - time < windowMs);
    const [oldest] = recent;
    if (oldest !== undefined && recent.length >= max) {
      throw new HttpError('too_many_attempts', 'Too many requests. Try again later', undefined, {
        retryAfterSeconds: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000)),
      });
    }
    uses.set(who, [...recent, now]);
    if (uses.size > 10_000) {
      uses = new Map([...uses].filter(([, times]) => now - (times.at(-1) ?? 0) < windowMs));
    }
  };
}
