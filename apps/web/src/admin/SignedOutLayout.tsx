import { Button, UiProvider } from '@prime/design-system';
import type { Language } from '@prime/shared';
import type { ReactNode } from 'react';
import horizontal from '../assets/PRIME-IIS_horizontal_reversed.svg';
import symbol from '../assets/PRIME-IIS_symbol_reversed.svg';
import { useDocument } from '../lib/i18n';

const NAME = {
  ar: 'لوحة التحكم',
  en: 'Dashboard',
};

/** The frame of the pages before the dashboard: the brand on one side, a form on the other. */
export function SignedOutLayout({
  language,
  onLanguageChange,
  title,
  description,
  children,
}: {
  language: Language;
  onLanguageChange: (language: Language) => void;
  title: string;
  description: string;
  children: ReactNode;
}) {
  useDocument(language, 'dashboard');
  const other = language === 'ar' ? 'en' : 'ar';
  return (
    <UiProvider language={language}>
      <title>{`${title} | PRIME IIS`}</title>
      <div className="grid min-h-dvh grid-rows-[auto_minmax(0,1fr)] lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:grid-rows-1">
        <header className="on-dark flex items-center bg-sidebar px-4 py-5 text-sidebar-foreground md:px-7 lg:flex-col lg:items-start lg:justify-between lg:p-12">
          <img src={horizontal} alt="PRIME IIS" className="w-44.5 lg:w-60" />
          <img src={symbol} alt="" className="w-3/5 max-w-90 max-lg:hidden" />
          <p className="text-lead font-medium max-lg:hidden">{NAME[language]}</p>
        </header>
        <main id="content" className="flex flex-col bg-card px-4 pt-4 pb-12 md:px-7">
          <Button lang={other} className="self-end" onClick={() => onLanguageChange(other)}>
            {other === 'ar' ? 'العربية' : 'English'}
          </Button>
          <div className="mx-auto my-auto w-full max-w-100 py-8">
            <h1 className="text-[30px] leading-tight font-bold">{title}</h1>
            <p className="mt-2 mb-8 text-muted-foreground">{description}</p>
            {children}
          </div>
        </main>
      </div>
    </UiProvider>
  );
}
