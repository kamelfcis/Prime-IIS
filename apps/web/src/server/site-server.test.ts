import { existsSync, readFileSync } from 'node:fs';
import { beforeEach, expect, it, vi } from 'vitest';
import { createSiteServer } from '../../edge/site-server';
import { onRequest } from '../../functions/[[path]]';

let files: Record<string, string>;
let reads: string[];
let time: number;
let isDown: boolean;
let serve: ReturnType<typeof createSiteServer>;
const version = (name: string) => ({
  'current.json': JSON.stringify({ version: name }),
  [`v/${name}/ar/index.html`]: `${name} ar`,
  [`v/${name}/ar/404.html`]: `${name} ar missing`,
  [`v/${name}/en/index.html`]: `${name} en`,
  [`v/${name}/en/404.html`]: `${name} en missing`,
});

beforeEach(() => {
  files = version('1');
  reads = [];
  time = 0;
  isDown = false;
  serve = createSiteServer({
    now: () => time,
    read: async (key) => {
      reads.push(key);
      if (isDown) throw new Error('down');
      return files[key] ?? null;
    },
  });
});
const get = async (path: string, more = {}) => {
  const page = await serve({ method: 'GET', url: `https://www.example.com${path}`, ...more });
  return page && { status: page.status, text: await page.text(), headers: page.headers };
};

it('answers with the finished page, or a real 404', async () => {
  expect(await get('/ar')).toMatchObject({ status: 200, text: '1 ar' });
  expect(await get('/en?utm_source=mail')).toMatchObject({ status: 200, text: '1 en' });
  expect(await get('/en/missing/page')).toMatchObject({ status: 404, text: '1 en missing' });
  expect(await get('/fr')).toMatchObject({ status: 404, text: '1 ar missing' });
  expect((await get('/'))?.headers.get('location')).toBe('https://www.example.com/ar');
  expect((await get('/en/'))?.headers.get('location')).toBe('https://www.example.com/en');
});

it('answers with the privacy page and the files for search engines when they exist', async () => {
  expect(await get('/en/privacy')).toMatchObject({ status: 404, text: '1 en missing' });
  expect((await get('/sitemap.xml'))?.status).toBe(404);
  // It can appear within the same version, so browsers must not keep the 404
  expect((await get('/en/privacy'))?.headers.get('etag')).toBeNull();
  expect((await get('/en'))?.headers.get('etag')).toBe('"1"');
  files['v/1/en/privacy.html'] = 'policy';
  files['v/1/sitemap.xml'] = '<urlset/>';
  files['v/1/robots.txt'] = 'User-agent: *';
  time = 24 * 60 * 60 * 1000;
  await get('/en');
  time += 60_000;
  expect(await get('/en/privacy')).toMatchObject({ status: 200, text: 'policy' });
  expect((await get('/en/privacy/'))?.headers.get('location')).toBe(
    'https://www.example.com/en/privacy',
  );
  const map = await get('/sitemap.xml');
  expect(map?.text).toBe('<urlset/>');
  expect(map?.headers.get('content-type')).toContain('xml');
  expect((await get('/robots.txt'))?.headers.get('content-type')).toContain('text/plain');
});

it('sends the same safety headers as the files of the build', async () => {
  const lines = readFileSync(new URL('../../public/_headers', import.meta.url), 'utf8')
    .split('\n\n')[0]
    ?.split('\n')
    .slice(1);
  expect(lines?.length).toBe(6);
  const page = await get('/ar');
  for (const line of lines ?? []) {
    const [name = '', value] = line.trim().split(': ');
    expect(page?.headers.get(name)).toBe(value);
  }
});

it('leaves the dashboard, previews and changes to the application', async () => {
  for (const path of ['/admin', '/admin/media', '/ar?preview=b.1.x']) {
    expect(await get(path)).toBeNull();
  }
  expect(await get('/ar', { method: 'POST' })).toBeNull();
  expect(await get('/administration')).toMatchObject({ status: 404 });
});

it('notices a switch after 30 seconds, and reads nothing twice before', async () => {
  await get('/ar');
  await get('/ar');
  expect(reads).toEqual(['current.json', 'v/1/ar/index.html']);
  files = { ...files, ...version('2') };
  expect((await get('/ar'))?.text).toBe('1 ar');
  time = 30_000;
  expect((await get('/ar'))?.text).toBe('2 ar');
});

it('does not mix two versions that arrive at the same time', async () => {
  const waiting: (() => void)[] = [];
  let pointer = '1';
  const slow = createSiteServer({
    now: () => 0,
    keepMs: 0,
    read: (key) => {
      const text = key === 'current.json' ? JSON.stringify({ version: pointer }) : `page of ${key}`;
      return new Promise((resolve) => waiting.push(() => resolve(text)));
    },
  });
  const ask = () => slow({ method: 'GET', url: 'https://www.example.com/ar' });
  const old = ask();
  pointer = '2';
  const fresh = ask();
  // Both pointers arrive together, then the new page before the old one
  for (const answer of waiting.splice(0)) answer();
  await vi.waitFor(() => expect(waiting).toHaveLength(2));
  for (const answer of waiting.splice(0).reverse()) answer();
  for (const page of [await old, await fresh]) {
    const version = page?.headers.get('etag')?.replaceAll('"', '');
    expect(await page?.text()).toBe(`page of v/${version}/ar/index.html`);
  }
  const later = ask();
  waiting.splice(0).forEach((answer) => answer());
  expect(await (await later)?.text()).toBe('page of v/2/ar/index.html');
});

it('answers "nothing new" to a browser that has the page', async () => {
  const etag = (await get('/ar'))?.headers.get('etag');
  expect(await get('/ar', { ifNoneMatch: `W/${etag}` })).toMatchObject({ status: 304, text: '' });
  files = { ...files, ...version('2') };
  time = 30_000;
  expect(await get('/ar', { ifNoneMatch: etag })).toMatchObject({ status: 200, text: '2 ar' });
});

it('keeps the website open while the storage is down', async () => {
  await get('/ar');
  isDown = true;
  time = 60_000;
  expect((await get('/ar'))?.text).toBe('1 ar');
  // A page that it never read falls back to the application
  expect(await get('/en')).toBeNull();
});

it('uses the application before the first publication', async () => {
  files = {};
  expect(await get('/ar')).toBeNull();
});

it('works as a Cloudflare function', async () => {
  const context = (path: string) => ({
    request: new Request(`https://www.example.com${path}`),
    env: {
      SITE: {
        get: async (key: string) => (key in files ? { text: async () => files[key] ?? '' } : null),
      },
    },
    next: async () => new Response('application'),
  });
  expect(await (await onRequest(context('/en'))).text()).toBe('1 en');
  expect(await (await onRequest(context('/admin'))).text()).toBe('application');
});

it('lets search engines into the shell, which stands in while the storage is down', () => {
  expect(readFileSync(new URL('../../index.html', import.meta.url), 'utf8')).not.toContain(
    'noindex',
  );
});

it('leaves missing files to Cloudflare, which does not keep a 404', () => {
  const file = (name: string) => new URL(`../../public/${name}`, import.meta.url);
  // Cloudflare looks for the nearest 404.html. One at the top would switch off the dashboard's addresses
  expect(existsSync(file('assets/404.html'))).toBe(true);
  expect(existsSync(file('404.html'))).toBe(false);
  // A rule for every address would answer a missing file with a page, kept for a year
  expect(existsSync(file('_redirects'))).toBe(false);
});
