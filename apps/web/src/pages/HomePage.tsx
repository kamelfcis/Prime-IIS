import type { SiteSnapshot } from '@prime/shared';
import { Suspense, useEffect, type ComponentType } from 'react';
import { useLocation } from 'react-router';
import { useSite } from '../site/site-data';
import { SiteHead } from '../site/SiteHead';
import { FALLBACK, isTemplateId, TEMPLATES } from '../templates/registry';

/** The browser looked for the section of the address before the content was there. */
function GoToHash() {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);
  return null;
}

/** Draws the published content with the template that the dashboard chose. */
export function HomePage() {
  const site = useSite();
  // The snapshot and its template belong together, which the registry cannot express
  const Home = TEMPLATES[isTemplateId(site.template) ? site.template : FALLBACK]
    .Home as unknown as ComponentType<{ site: SiteSnapshot }>;
  return (
    <>
      <SiteHead />
      <Suspense fallback={<div className="min-h-dvh" />}>
        <Home site={site} />
        <GoToHash />
      </Suspense>
    </>
  );
}
