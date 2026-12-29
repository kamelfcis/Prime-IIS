import { UiProvider } from '@prime/design-system';
import { DEFAULT_LANGUAGE, isLanguage } from '@prime/shared';
import { useRef } from 'react';
import { Outlet, ScrollRestoration, useParams } from 'react-router';
import { useDocument } from '../lib/i18n';
import { SkipLink } from '../lib/SkipLink';
import { useFocusOnNavigation } from '../lib/use-focus-on-navigation';
import { NotFoundPage } from '../pages/NotFoundPage';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';

export function SiteLayout() {
  const { lang } = useParams();
  // The page for an unknown language is shown in the default one
  const known = isLanguage(lang);
  const language = known ? lang : DEFAULT_LANGUAGE;
  const content = useRef<HTMLElement>(null);
  useDocument(language, 'site');
  useFocusOnNavigation(content);

  return (
    <UiProvider language={language}>
      <SkipLink />
      <div className="flex min-h-dvh flex-col">
        {known && <SiteHeader />}
        <main ref={content} id="content" tabIndex={-1} className="flex-1 outline-none">
          {known ? <Outlet /> : <NotFoundPage />}
        </main>
        {known && <SiteFooter />}
      </div>
      <ScrollRestoration />
    </UiProvider>
  );
}
