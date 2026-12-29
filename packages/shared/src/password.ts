export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 200;
export type PasswordProblem = 'too_short' | 'too_long' | 'too_common';

/** Words that guessing tools try first, and words that everyone knows about us. */
const COMMON = [
  ...['password', 'passw0rd', 'welcome', 'letmein', 'iloveyou', 'administrator', 'admin'],
  ...['qwertyuiop', 'qwerty', 'azerty', 'asdfghjkl', 'zxcvbnm', '1q2w3e4r5t', '1qaz2wsx'],
  ...['changeme', 'monkey', 'dragon', 'football', 'secret', 'login', 'master', 'egypt', 'cairo'],
  ...['primeiis', 'prime', 'industrial', 'systems', '01234567890', '1234567890', '9876543210'],
];
/** What must be left once the guessable parts are gone. */
const UNGUESSABLE_LENGTH = 6;

/** Says why a password may not be used, or null. Length matters most, so no symbol is required. */
export function passwordProblem(
  password: string,
  person: { email?: string; name?: string } = {},
): PasswordProblem | null {
  if (password.length < PASSWORD_MIN) return 'too_short';
  if (password.length > PASSWORD_MAX) return 'too_long';

  const own = [person.email?.split('@')[0], ...(person.name?.split(/\s+/) ?? [])]
    .map((part) => part?.toLowerCase() ?? '')
    .filter((part) => part.length >= 3);
  let rest = password.toLowerCase();
  for (const word of [...own, ...COMMON].sort((a, b) => b.length - a.length)) {
    rest = rest.replaceAll(word, '');
  }
  // "aaaaaaaaaaaa" and "abababababab" are long but not strong
  return new Set(rest).size < UNGUESSABLE_LENGTH ? 'too_common' : null;
}
