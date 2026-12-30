import { directionOf, type Language, type SiteSnapshot } from '@prime/shared';
import { DATA_ID, embed } from '../site/finished-page';

type Manifest = Record<string, { file: string; css?: string[]; imports?: string[] }>;

/** What the first screen is written in. The rest of the fonts follow by themselves. */
const FONTS: Record<Language, readonly string[]> = {
  ar: ['ibm-plex-sans-arabic-arabic-400-normal', 'ibm-plex-sans-arabic-arabic-700-normal'],
  en: ['ibm-plex-sans-latin-400-normal', 'barlow-latin-700-normal'],
};
/** Early fonts, so that the text does not change its size while someone reads. */
export const fontsOf = (manifest: Manifest, language: Language): string[] =>
  FONTS[language].flatMap(
    (name) =>
      Object.entries(manifest).find(([key]) => key.endsWith(`/${name}.woff2`))?.[1].file ?? [],
  );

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
    fonts,
  }: { path: string; site: SiteSnapshot; markup: string; files: string[]; fonts: string[] },
): string {
  const start = markup.indexOf(ROOT);
  if (start < 0 || !shell.includes(`${ROOT}</div>`)) throw new Error('The page has no #root');
  // React writes what belongs into the head before the first element
  const head = markup.slice(0, start);
  const preloads = [
    ...fonts.map((file) => `<link rel="preload" as="font" crossorigin href="/${file}">`),
    ...files.map((file) => `<link rel="modulepreload" crossorigin href="/${file}">`),
  ];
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
