import { createHash } from 'node:crypto';
import { text } from 'node:stream/consumers';
import {
  LANGUAGES,
  type PublishedContent,
  type SiteSnapshot,
  type TemplateId,
} from '@prime/shared';
import { StrictMode } from 'react';
import { prerenderToNodeStream } from 'react-dom/static';
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from 'react-router';
import manifestText from '../../dist/.vite/manifest.json?raw';
import shell from '../../dist/index.html?raw';
import { routes } from '../app/routes';
import { forgetSite, rememberSite } from '../site/site-data';
import { filesOf, fontsOf, toDocument } from './document';
import { searchFiles } from './search-files';

const manifest = JSON.parse(manifestText);

/** The pages name the files of one build, so another build needs new pages. */
export const build = createHash('sha256')
  .update(shell)
  .update(manifestText)
  .digest('hex')
  .slice(0, 8);

async function draw(path: string): Promise<string> {
  const handler = createStaticHandler(routes);
  const context = await handler.query(new Request(`http://website${path}`));
  if (context instanceof Response) throw new Error(`${path} leads somewhere else`);
  let failure: unknown;
  const { prelude } = await prerenderToNodeStream(
    <div id="root">
      <StrictMode>
        <StaticRouterProvider
          router={createStaticRouter(handler.dataRoutes, context)}
          context={context}
          hydrate={false}
        />
      </StrictMode>
    </div>,
    {
      // React would leave a hole in the page and carry on
      onError: (error) => void (failure ??= error),
      // Otherwise large parts come hidden, and only a script puts them into place
      progressiveChunkSize: Number.POSITIVE_INFINITY,
    },
  );
  const markup = await text(prelude);
  if (failure) throw failure;
  return markup;
}

/** Draws every page of the website in one template. Call it again only after it has finished. */
export async function renderSite(
  content: PublishedContent,
  template: TemplateId,
): Promise<{ key: string; html: string }[]> {
  const files = filesOf(manifest, `src/templates/${template}/Home${template.toUpperCase()}.tsx`);
  const pages: { key: string; html: string }[] = [];
  try {
    for (const language of LANGUAGES) {
      const site: SiteSnapshot = content[language][template];
      forgetSite();
      rememberSite(site);
      for (const [name, path] of [
        ['index', `/${language}`],
        ['404', `/${language}/404`],
        ...(site.privacy ? ([['privacy', `/${language}/privacy`]] as const) : []),
      ] as const) {
        const html = toDocument(shell, {
          path,
          site,
          markup: await draw(path),
          files: name === 'index' ? files : [],
          fonts: fontsOf(manifest, language),
        });
        pages.push({ key: `${language}/${name}.html`, html });
      }
    }
  } finally {
    forgetSite();
  }
  const { company, privacy } = content.ar[template];
  return [...pages, ...searchFiles(company.website, privacy ? ['', '/privacy'] : [''])];
}
