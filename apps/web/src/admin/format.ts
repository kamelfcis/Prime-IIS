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

/** For example "1.4 MB". */
export function formatBytes(bytes: number): string {
  const [value, unit] = bytes < 1_000_000 ? [bytes / 1000, 'KB'] : [bytes / 1_000_000, 'MB'];
  return `${value.toLocaleString('en', { maximumFractionDigits: 1 })} ${unit}`;
}
