// Runs at Cloudflare and in the local preview, so it uses only what both know.

/** The same as in public/_headers, which Cloudflare does not add to these answers. */
export const SAFETY = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  // The dashboard shows previews in a frame, other websites may not
  'X-Frame-Options': 'SAMEORIGIN',
  'Strict-Transport-Security': 'max-age=31536000',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
};

type Read = (key: string) => Promise<string | null>;
const LANGUAGES = ['ar', 'en'];
/** Pages by the address behind the language. The others are 404. */
const PAGES: Record<string, string> = { '': 'index', privacy: 'privacy' };
const SEARCH_FILES: Record<string, string> = {
  '/robots.txt': 'text/plain; charset=utf-8',
  '/sitemap.xml': 'application/xml; charset=utf-8',
};
/** Other files belong to the build. */
export const isSearchFile = (pathname: string) => Object.hasOwn(SEARCH_FILES, pathname);

/**
 * Answers visitors with the finished pages of the current version. Null means: this address is not
 * a finished page, use the files of the build instead.
 */
export function createSiteServer({
  read,
  keepMs = 30_000,
  now = Date.now,
}: {
  read: Read;
  /** How long a switch may stay unnoticed. */
  keepMs?: number;
  now?: () => number;
}) {
  let pointer: { version: string; at: number } | null = null;
  /** By version and name, because two versions can be on their way at the same time. */
  let pages = new Map<string, string>();

  async function currentVersion(): Promise<string | null> {
    if (pointer && now() - pointer.at < keepMs) return pointer.version;
    try {
      const text = await read('current.json');
      if (!text) return null;
      const version = String((JSON.parse(text) as { version: unknown }).version);
      if (version !== pointer?.version) pages = new Map();
      pointer = { version, at: now() };
      return version;
    } catch {
      // The storage has a problem. The last known version is better than nothing
      return pointer?.version ?? null;
    }
  }
  async function readPage(version: string, name: string): Promise<string | null> {
    const key = `v/${version}/${name}`;
    const known = pages.get(key);
    if (known) return known;
    const html = await read(key).catch(() => null);
    if (html) pages.set(key, html);
    return html;
  }

  return async function serve(request: {
    method: string;
    url: string;
    ifNoneMatch?: string | null;
  }): Promise<Response | null> {
    const { pathname, searchParams } = new URL(request.url);
    if (!['GET', 'HEAD'].includes(request.method)) return null;
    if (/^\/(admin|gallery|card|document)(\/|$)/.test(pathname) || searchParams.has('preview'))
      return null;

    const version = await currentVersion();
    if (!version) return null;
    if (pathname === '/') return Response.redirect(new URL('/ar', request.url).href, 302);

    const [, first = '', ...rest] = pathname.split('/');
    const isLanguage = LANGUAGES.includes(first);
    if (isLanguage && rest.length > 0 && rest.at(-1) === '') {
      const target = pathname.replace(/\/+$/, '');
      return Response.redirect(new URL(target, request.url).href, 308);
    }
    const language = isLanguage ? first : 'ar';
    const path = rest.join('/');
    const name = isLanguage && Object.hasOwn(PAGES, path) ? PAGES[path] : undefined;
    const found = isSearchFile(pathname)
      ? await readPage(version, pathname.slice(1))
      : name
        ? await readPage(version, `${language}/${name}.html`)
        : null;
    // The homepage always exists. If it cannot be read, the application takes over
    if (!found && name === 'index') return null;
    const body = found ?? (await readPage(version, `${language}/404.html`));
    if (!body) return null;

    const etag = `"${version}"`;
    const headers = {
      ...SAFETY,
      'Content-Type': (found && SEARCH_FILES[pathname]) || 'text/html; charset=utf-8',
      // Browsers ask every time and get a short "nothing new"
      'Cache-Control': 'public, max-age=0, must-revalidate',
      // A missing page can appear within the same version, so it is never "nothing new"
      ...(found ? { ETag: etag } : {}),
    };
    // Cloudflare marks the tag as weak when it compresses the page
    if (found && request.ifNoneMatch?.replace(/^W\//, '') === etag) {
      return new Response(null, { status: 304, headers });
    }
    return new Response(request.method === 'HEAD' ? null : body, {
      status: found ? 200 : 404,
      headers,
    });
  };
}
