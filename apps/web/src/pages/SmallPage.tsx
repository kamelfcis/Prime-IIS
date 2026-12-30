import { Button, UiProvider } from '@prime/design-system';
import type { Language } from '@prime/shared';
import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import logo from '../assets/PRIME-IIS_horizontal_reversed.svg';
import { useDocument } from '../lib/i18n';

/** "?lang=en" in the address. These pages have one address for both languages. */
export const useAddressLanguage = (): Language =>
  useSearchParams()[0].get('lang') === 'en' ? 'en' : 'ar';

/** A page that people open from a QR code or an email. It stands alone, so it opens fast. */
export function SmallPage({
  language,
  title,
  children,
}: {
  language: Language;
  title: string;
  children: ReactNode;
}) {
  const [, setParams] = useSearchParams();
  const other = language === 'ar' ? 'en' : 'ar';
  useDocument(language, 'site');
  return (
    <UiProvider language={language}>
      <title>{title}</title>
      <meta name="robots" content="noindex" />
      {/* The address can hold a key. Other websites must not see it */}
      <meta name="referrer" content="no-referrer" />
      <main className="flex min-h-dvh justify-center bg-secondary sm:py-10">
        <div className="flex w-full max-w-115 flex-col self-start overflow-hidden bg-card max-sm:min-h-dvh sm:rounded-lg sm:shadow-md">
          <header className="on-dark flex items-center justify-between gap-4 bg-navy-900 px-6 py-5 text-white">
            <img src={logo} alt="PRIME IIS" className="h-11 w-auto" />
            <Button
              variant="ghost"
              lang={other}
              onClick={() => setParams({ lang: other }, { replace: true })}
            >
              {other === 'ar' ? 'العربية' : 'English'}
            </Button>
          </header>
          <div aria-live="polite" className="min-h-60">
            {children}
          </div>
        </div>
      </main>
    </UiProvider>
  );
}
