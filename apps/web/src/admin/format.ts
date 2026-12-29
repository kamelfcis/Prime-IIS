import { useUiLanguage } from '@prime/design-system';

const LOCALES = { ar: 'ar-EG-u-nu-latn', en: 'en-GB' };

/** Date and time in the user's language and the time zone of the computer. */
export function useFormatTime(): (iso: string) => string {
  const format = new Intl.DateTimeFormat(LOCALES[useUiLanguage()], {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  return (iso) => format.format(new Date(iso));
}
