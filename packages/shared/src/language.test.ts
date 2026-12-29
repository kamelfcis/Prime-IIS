import { describe, expect, it } from 'vitest';
import { directionOf, isLanguage } from './language';

describe('language', () => {
  it('accepts only supported languages', () => {
    expect(isLanguage('ar')).toBe(true);
    expect(isLanguage('en')).toBe(true);
    for (const value of ['AR', 'fr', '', null, undefined]) expect(isLanguage(value)).toBe(false);
  });

  it('gives the reading direction', () => {
    expect(directionOf('ar')).toBe('rtl');
    expect(directionOf('en')).toBe('ltr');
  });
});
