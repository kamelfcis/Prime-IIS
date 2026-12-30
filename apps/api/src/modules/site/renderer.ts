import { access } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { repositoryRoot } from '@prime/database';
import type { PublishedContent, TemplateId } from '@prime/shared';

export type RenderedPage = { key: string; html: string };
/** The website's own code, built for the server. It draws the same pages as the browser. */
export type SiteRenderer = {
  /** Changes with every build, because the pages name its files. */
  build: string;
  renderSite: (content: PublishedContent, template: TemplateId) => Promise<RenderedPage[]>;
};

/** Null while the website was not built, which is normal during development. */
export async function loadRenderer(folder: string): Promise<SiteRenderer | null> {
  const file = path.resolve(repositoryRoot(), folder, 'render.js');
  const exists = await access(file).then(
    () => true,
    () => false,
  );
  return exists ? ((await import(pathToFileURL(file).href)) as SiteRenderer) : null;
}
