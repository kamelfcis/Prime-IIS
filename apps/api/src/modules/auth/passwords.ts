import { randomInt } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';
import { passwordProblem } from '@prime/shared';
import { HttpError } from '../../http/errors';

// Argon2id is the default algorithm. Above the OWASP minimum of 19 MB and 2 rounds
const COST = { memoryCost: 65_536, timeCost: 3, parallelism: 1 };
// Without characters that look alike
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

export const hashPassword = (password: string) => hash(password, COST);

/** Compared when the account does not exist, so the answer takes equally long. */
const nobody = hashPassword(temporaryPassword());

export async function verifyPassword(stored: string | undefined, password: string) {
  const matches = await verify(stored ?? (await nobody), password);
  return stored !== undefined && matches;
}

/** Sixteen random characters, about 79 bits. */
export function temporaryPassword(): string {
  const letters = Array.from({ length: 16 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  return letters.replace(/.{4}(?=.)/g, '$&-');
}

export function requireGoodPassword(password: string, person: { email: string; name: string }) {
  const problem = passwordProblem(password, person);
  if (problem) {
    throw new HttpError('validation_failed', 'This password may not be used', {
      newPassword: problem,
    });
  }
}
