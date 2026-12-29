import { DEFAULT_LANGUAGE, type Language } from '@prime/shared';
import { createContext, use } from 'react';

export const LanguageContext = createContext<Language>(DEFAULT_LANGUAGE);

export function useLanguage(): Language {
  return use(LanguageContext);
}
