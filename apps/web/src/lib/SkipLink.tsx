import { useText } from './i18n';

const TEXT = { ar: 'انتقل إلى المحتوى', en: 'Skip to content' };

export function SkipLink() {
  return (
    <a
      href="#content"
      className="sr-only rounded-md bg-foreground font-semibold text-background focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-(--layer-toast) focus:px-4 focus:py-3"
    >
      {useText(TEXT)}
    </a>
  );
}
