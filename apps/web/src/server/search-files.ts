import { DEFAULT_LANGUAGE, LANGUAGES } from '@prime/shared';

const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The files that tell search engines what exists. Without a website address, there is no list. */
export function searchFiles(
  website: string | null,
  paths: readonly string[],
  published = new Date(),
): { key: string; html: string }[] {
  const root = website?.replace(/\/$/, '');
  const robots = ['User-agent: *', 'Disallow: /admin'];
  if (!root) return [{ key: 'robots.txt', html: `${robots.join('\n')}\n` }];

  const address = (language: string, path: string) => escape(`${root}/${language}${path}`);
  const entries = paths.flatMap((path) =>
    LANGUAGES.map((language) =>
      [
        '  <url>',
        `    <loc>${address(language, path)}</loc>`,
        `    <lastmod>${published.toISOString().slice(0, 10)}</lastmod>`,
        ...LANGUAGES.map(
          (other) =>
            `    <xhtml:link rel="alternate" hreflang="${other}" href="${address(other, path)}"/>`,
        ),
        `    <xhtml:link rel="alternate" hreflang="x-default" href="${address(DEFAULT_LANGUAGE, path)}"/>`,
        '  </url>',
      ].join('\n'),
    ),
  );
  const sitemap = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...entries,
    '</urlset>',
  ];
  return [
    { key: 'sitemap.xml', html: `${sitemap.join('\n')}\n` },
    { key: 'robots.txt', html: `${[...robots, `Sitemap: ${root}/sitemap.xml`].join('\n')}\n` },
  ];
}
