import { describe, expect, it } from 'vitest';
import { passwordProblem } from './password';

const person = { email: 'sara.adel@example.com', name: 'Sara Adel' };

describe('passwordProblem', () => {
  it.each([
    ['short-one', 'too_short'],
    ['x'.repeat(201), 'too_long'],
    ['Password12345', 'too_common'],
    ['PrimeIIS@2026', 'too_common'],
    ['qwertyuiop123', 'too_common'],
    ['aaaaaaaaaaaaaaaa', 'too_common'],
    ['Sara.Adel.123', 'too_common'],
  ])('refuses %s', (password, problem) => {
    expect(passwordProblem(password, person)).toBe(problem);
  });

  it.each(['violet kettle orbit', 'k7pw-x2mn-94hq-tbvd', 'مفتاح أزرق فوق الرف'])(
    'accepts %s',
    (password) => {
      expect(passwordProblem(password, person)).toBeNull();
    },
  );
});
