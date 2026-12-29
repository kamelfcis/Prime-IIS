import { DEFAULT_LANGUAGE, LANGUAGES } from '@prime/shared';
import { useStoredChoice } from '../lib/use-stored-choice';

/** The language of the pages before sign-in. Afterwards the account decides. */
export const useSignedOutLanguage = () =>
  useStoredChoice('prime-admin-language', LANGUAGES, DEFAULT_LANGUAGE);
