import { directionOf, type SiteSnapshot } from '@prime/shared';
import { DATA_ID, embed } from '../site/finished-page';

type Manifest = Record<string, { file: string; css?: string[]; imports?: string[] }>;

/** The files of one template, so the browser asks for them at once instead of one after another. */
export function filesOf(manifest: Manifest, source: string): string[] {
  const found = new Set<string>();
  const add = (name: string) => {
    const entry = manifest[name];
    if (!entry || found.has(entry.file) || name === 'index.html') return;
    found.add(entry.file);
    entry.imports?.forEach(add);
  };
  add(source);
  return [...found].filter((file) => file.endsWith('.js'));
}

const ROOT = '<div id="root">';

/** Puts a drawn page into the built index.html. */
export function toDocument(
  shell: string,
  {
    path,
    site,
    markup,
    files,
  }: { path: string; site: SiteSnapshot; markup: string; files: string[] },
): string {
  const start = markup.indexOf(ROOT);
  if (start < 0 || !shell.includes(`${ROOT}</div>`)) throw new Error('The page has no #root');
  // React writes what belongs into the head before the first element
  const head = markup.slice(0, start);
  const preloads = files.map((file) => `<link rel="modulepreload" crossorigin href="/${file}">`);
  const data = `<script type="application/json" id="${DATA_ID}">${embed({ path, site })}</script>`;
  const { language } = site;
  // Functions, because "$" has a meaning in replacement texts
  return shell
    .replace(
      /<html[^>]*>/,
      () => `<html lang="${language}" dir="${directionOf(language)}" data-surface="site">`,
    )
    .replace(/<title>.*?<\/title>/s, () => '')
    .replace('</head>', () => `${head}${preloads.join('')}</head>`)
    .replace(`${ROOT}</div>`, () => `${markup.slice(start)}${data}`);
}
