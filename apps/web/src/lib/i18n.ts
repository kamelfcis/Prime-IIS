import { useUiLanguage } from '@prime/design-system';
import { directionOf, type Language } from '@prime/shared';
import { useLayoutEffect } from 'react';

/** Texts in both languages. TypeScript refuses a key that one language lacks. */
export type Texts<T> = Record<Language, T>;

export function useText<T>(texts: Texts<T>): T {
  return texts[useUiLanguage()];
}

/** Sets the language, direction and token set of the whole document. */
export function useDocument(language: Language, surface: 'site' | 'dashboard'): void {
  useLayoutEffect(() => {
    const html = document.documentElement;
    html.lang = language;
    html.dir = directionOf(language);
    html.dataset.surface = surface;
  }, [language, surface]);
}
