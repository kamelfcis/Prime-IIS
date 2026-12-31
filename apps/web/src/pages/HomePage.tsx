import type { SiteSnapshot } from '@prime/shared';
import { Suspense, useEffect, type ComponentType } from 'react';
import { readFinishedPage } from '../site/finished-page';
import { useArrivals } from '../site/motion';
import { goToSection } from '../site/sections';
import { useSite } from '../site/site-data';
import { SiteHead } from '../site/SiteHead';
import { FALLBACK, isTemplateId, TEMPLATES } from '../templates/registry';

/** The browser and the menu looked for the section of the address before the content was there. */
function GoToHash() {
  useEffect(() => {
    // In a finished page, the browser found the section by itself
    const isDrawn = readFinishedPage()?.path === window.location.pathname;
    if (!isDrawn) goToSection(window.location.hash.slice(1), { glide: false });
  }, []);
  return null;
}

/** Stands beside the content, so it starts when the content is there. */
function Arrivals({ of }: { of: SiteSnapshot }) {
  useArrivals(of);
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
        <Arrivals of={site} />
      </Suspense>
    </>
  );
}
