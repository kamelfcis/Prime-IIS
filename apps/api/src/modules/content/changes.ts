import { isDeepStrictEqual } from 'node:util';
import { HttpError } from '../../http/errors';

type Values = Record<string, unknown>;

/** Names of the fields that differ. Texts can be long, so the log keeps only the names. */
export const changedFields = (before: Values, after: Values): string[] =>
  Object.keys(after).filter(
    (name) => !isDeepStrictEqual(before[name] ?? null, after[name] ?? null),
  );

/** Refuses to overwrite a version that the person has not seen. */
export function requireSeen(updatedAt: Date, seenAt: string): void {
  if (updatedAt.getTime() !== Date.parse(seenAt)) {
    throw new HttpError('conflict', 'Someone else changed this in the meantime');
  }
}

/** Always later than the version before, even within one millisecond. */
export const nextVersion = (before: Date): Date =>
  new Date(Math.max(Date.now(), before.getTime() + 1));
