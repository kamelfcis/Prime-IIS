import { publishedContentSchema, type PublishedContent } from '@prime/shared';
import { describe, expect, it, vi } from 'vitest';
import { embed } from '../site/finished-page';
import { site } from '../test/site';
import { filesOf, toDocument } from './document';

// The real files exist only after a build
vi.mock('../../dist/index.html?raw', () => ({
  default:
    '<!doctype html><html lang="ar" dir="rtl"><head><title>x</title></head><body><div id="root"></div></body></html>',
}));
vi.mock('../../dist/.vite/manifest.json?raw', () => ({
  default: JSON.stringify({
    'index.html': { file: 'assets/index.js', imports: ['_far.js'] },
    'src/templates/a/HomeA.tsx': {
      file: 'assets/HomeA.js',
      imports: ['index.html', '_quote.js'],
    },
    '_quote.js': { file: 'assets/quote.js', imports: ['index.html'] },
    '_far.js': { file: 'assets/far.js' },
    '../fonts/barlow-latin-700-normal.woff2': { file: 'assets/barlow.woff2' },
  }),
}));

const both = (html: string): PublishedContent => {
  const presentation = { ...site.presentation, heroTitle: html };
  const inLanguage = (language: 'ar' | 'en') => ({
    a: { ...site, language, presentation },
    b: { ...site, language, template: 'b', presentation },
    c: { ...site, language, template: 'c', presentation },
  });
  return { ar: inLanguage('ar'), en: inLanguage('en') } as unknown as PublishedContent;
};

describe('finished pages', () => {
  it('hold the text, the head and the content of their language', async () => {
    const { renderSite, build } = await import('./render');
    expect(build).toMatch(/^[0-9a-f]{8}$/);
    const pages = await renderSite(both('The $& right <part>'), 'a');
    expect(pages.map(({ key }) => key)).toEqual([
      'ar/index.html',
      'ar/404.html',
      'en/index.html',
      'en/404.html',
      'sitemap.xml',
      'robots.txt',
    ]);
    const html = pages[2]?.html ?? '';
    const [head = '', body = ''] = html.split('</head>');
    expect(html).toContain('<html lang="en" dir="ltr" data-surface="site">');
    expect(pages[0]?.html).toContain('<html lang="ar" dir="rtl" data-surface="site">');
    expect(head).toContain('<title>PRIME IIS | Parts</title>');
    expect(head.match(/<title>/g)).toHaveLength(1);
    expect(head).toContain('rel="canonical" href="https://www.primeiis.com/en"');
    expect(head).toContain('modulepreload" crossorigin href="/assets/quote.js"');
    expect(head).not.toContain('/assets/index.js"');
    expect(body).toContain('The $&amp; right &lt;part&gt;');
    // Readable without scripts
    expect(body).not.toMatch(/<div hidden|\$RC/);
    expect(body).toContain('"path":"/en"');
    expect(head).toContain('rel="preload" as="font" crossorigin href="/assets/barlow.woff2"');
    expect(pages[3]?.html).toContain('Page not found');
    // Search engines may show everything except the page for wrong addresses
    expect(pages.filter((page) => page.html.includes('noindex')).map(({ key }) => key)).toEqual([
      'ar/404.html',
      'en/404.html',
    ]);
  });

  it('include the privacy page only when there is a policy', async () => {
    const { renderSite } = await import('./render');
    const content = both('x');
    const file = (files: { key: string; html: string }[], name: string) =>
      files.find(({ key }) => key === name)?.html ?? '';
    const without = await renderSite(content, 'a');
    expect(file(without, 'en/privacy.html')).toBe('');
    expect(file(without, 'en/index.html')).not.toContain('/en/privacy');
    expect(file(without, 'sitemap.xml')).not.toContain('privacy');

    for (const language of ['ar', 'en'] as const) {
      content[language].a.privacy = '## Your data\n- <b>Kept</b> safe\n\nAsk us.';
    }
    const pages = await renderSite(content, 'a');
    const policy = file(pages, 'en/privacy.html');
    expect(policy).toContain('>Your data</h2>');
    expect(policy).toContain('<li>&lt;b&gt;Kept&lt;/b&gt; safe</li>');
    expect(policy).toContain('rel="canonical" href="https://www.primeiis.com/en/privacy"');
    expect(file(pages, 'en/index.html')).toContain('href="/en/privacy"');
    const map = file(pages, 'sitemap.xml');
    expect(map.match(/<loc>/g)).toHaveLength(4);
    expect(map).toContain('<loc>https://www.primeiis.com/ar/privacy</loc>');
    expect(file(pages, 'robots.txt')).toContain('Sitemap: https://www.primeiis.com/sitemap.xml');
    expect(file(pages, 'robots.txt')).toContain('Disallow: /admin');
  });

  it('are not finished with a hole when a part cannot be drawn', async () => {
    const { renderSite } = await import('./render');
    const broken = both('x');
    // Only the homepage uses it, so header and footer would still appear
    broken.en.a.presentation.supplyPoints = null as never;
    await expect(renderSite(broken, 'a')).rejects.toThrow();
    // The next one is not affected
    expect(await renderSite(both('y'), 'a')).toHaveLength(6);
  });

  it('cannot be left by a text', () => {
    const text = embed({
      path: '/en',
      site: { ...site, seo: { title: '</script><b>', description: '', picture: null } },
    });
    expect(text).not.toContain('</script>');
    expect(JSON.parse(text).site.seo.title).toBe('</script><b>');
  });

  it('tell search engines who the company is and what it offers', async () => {
    const { renderSite } = await import('./render');
    const html = (await renderSite(both('x'), 'a'))[2]?.html ?? '';
    const data = /<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html)?.[1] ?? '';
    const [company, website] = (JSON.parse(data) as { '@graph': Record<string, unknown>[] })[
      '@graph'
    ];
    expect(company).toMatchObject({ '@type': 'Organization', name: 'PRIME IIS' });
    expect(JSON.stringify(company?.hasOfferCatalog)).toContain(site.services[0]?.name);
    expect(website).toMatchObject({ '@type': 'WebSite', publisher: { '@id': company?.['@id'] } });
  });

  it('refuse a build without a place for the page', () => {
    const page = { path: '/en', site, markup: '<div id="root">x</div>', files: [], fonts: [] };
    expect(() => toDocument('<html></html>', page)).toThrow('#root');
    expect(filesOf({}, 'missing')).toEqual([]);
  });

  it('keep the repair work of template B without any category', async () => {
    const { isShown } = await import('../site/sections');
    const empty = { ...site, categories: [] };
    expect(isShown(empty, 'products')).toBe(false);
    const inB = { ...empty, template: 'b' } as never;
    expect(isShown(inB, 'products')).toBe(true);
    expect(isShown({ ...(inB as typeof site), hiddenSections: ['products'] }, 'products')).toBe(
      false,
    );
  });

  it('still understand what was published before this version', () => {
    const old = structuredClone(site) as Record<string, unknown> & typeof site;
    for (const field of ['sectionOrder', 'privacy']) delete old[field];
    old.seo = { title: 'x', description: 'y' } as typeof site.seo;
    old.brands = old.brands.map(({ id, name }) => ({ id, name })) as typeof site.brands;
    const read = publishedContentSchema.shape.en.shape.a.parse(old);
    expect(read).toMatchObject({ privacy: null, seo: { picture: null } });
    expect(read.sectionOrder).toHaveLength(6);
    expect(read.brands[0]?.logo).toBeNull();
  });

  it('use content of the shape that the API publishes', () => {
    expect(publishedContentSchema.shape.en.shape.a.safeParse(site).success).toBe(true);
  });
});
