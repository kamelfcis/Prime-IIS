import { Button, UiProvider } from '@prime/design-system';
import { DEFAULT_LANGUAGE, isLanguage } from '@prime/shared';
import { useRef, type ReactNode } from 'react';
import { Outlet, ScrollRestoration, useMatch, useParams, useSearchParams } from 'react-router';
import { useDocument, useText } from '../lib/i18n';
import { SkipLink } from '../lib/SkipLink';
import { useFocusOnNavigation } from '../lib/use-focus-on-navigation';
import { NotFoundPage } from '../pages/NotFoundPage';
import { FALLBACK, isTemplateId, TEMPLATES } from '../templates/registry';
import { GlideToSections } from './motion';
import { QuickBar } from './QuickBar';
import {
  PREVIEW_PARAMETER,
  SiteContext,
  useSiteData,
  type Failure,
  type SiteRequest,
} from './site-data';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';
import { SITE_TEXT } from './texts';

function Waiting() {
  const text = useText(SITE_TEXT);
  return (
    <div role="status" className="min-h-dvh">
      <title>PRIME IIS</title>
      <span className="sr-only">{text.loading}</span>
    </div>
  );
}

function LoadFailed({ reason, onRetry }: { reason: Failure; onRetry: () => void }) {
  const text = useText(SITE_TEXT);
  return (
    <main id="content" className="page-container py-20">
      <title>PRIME IIS</title>
      <h1 className="text-section leading-[1.1] font-bold">{text.loadFailed}</h1>
      <p className="mt-3 text-muted-foreground">
        {reason === 'access' ? text.previewFailed : text.loadFailedBody}
      </p>
      <Button variant="primary" size="large" className="mt-8" onClick={onRetry}>
        {text.retry}
      </Button>
    </main>
  );
}

function PreviewBar() {
  const { preview } = useText(SITE_TEXT);
  return (
    <aside
      aria-label={preview}
      className="bg-primary px-4 py-2 text-center text-small font-semibold text-primary-foreground"
    >
      <meta name="robots" content="noindex" />
      {/* The address holds the key to the preview, so other websites must not see it */}
      <meta name="referrer" content="no-referrer" />
      {preview}
    </aside>
  );
}

function Frame({ request, children }: { request: SiteRequest; children: ReactNode }) {
  const { site, failed, retry } = useSiteData(request);
  const isHome = useMatch('/:lang') !== null;
  const content = useRef<HTMLElement>(null);
  useFocusOnNavigation(content, site !== null);

  if (!site) return failed ? <LoadFailed reason={failed} onRetry={retry} /> : <Waiting />;
  // Only the homepage begins with a picture that the header can lie on
  const { tone } = TEMPLATES[isTemplateId(site.template) ? site.template : FALLBACK];
  return (
    <SiteContext value={site}>
      <div className="flex min-h-dvh flex-col [line-height:normal]">
        {request.preview && <PreviewBar />}
        <SiteHeader tone={isHome ? tone : 'light'} />
        <main ref={content} id="content" tabIndex={-1} className="flex-1 outline-none">
          {children}
        </main>
        <SiteFooter />
        {isHome && <QuickBar tone={tone} />}
      </div>
    </SiteContext>
  );
}

export function SiteLayout() {
  const { lang } = useParams();
  const [search] = useSearchParams();
  // The page for an unknown language is shown in the default one
  const known = isLanguage(lang);
  const language = known ? lang : DEFAULT_LANGUAGE;
  useDocument(language, 'site');
  const preview = search.get(PREVIEW_PARAMETER);

  return (
    <UiProvider language={language}>
      <SkipLink />
      {known ? (
        <Frame request={{ language, preview }}>
          <Outlet />
        </Frame>
      ) : (
        <main id="content" className="min-h-dvh">
          <NotFoundPage />
        </main>
      )}
      <GlideToSections />
      {/* Every newly loaded page has the key "default", so the key alone would mix them up */}
      <ScrollRestoration getKey={({ key, pathname, hash }) => `${key} ${pathname}${hash}`} />
    </UiProvider>
  );
}
