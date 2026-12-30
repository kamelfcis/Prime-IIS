import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwind from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { createSiteServer, isSearchFile } from './edge/site-server.ts';

const REPOSITORY = fileURLToPath(new URL('../..', import.meta.url));

/** Lets "vite preview" answer like Cloudflare does, from the local storage folder. */
function finishedPages(storage: string): Plugin {
  const folder = path.resolve(REPOSITORY, storage, 'site');
  const serve = createSiteServer({
    read: (key) => readFile(path.join(folder, key), 'utf8').catch(() => null),
    keepMs: 1000,
  });
  return {
    name: 'finished-pages',
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = `http://${req.headers.host}${req.url}`;
        // Files of the build have an extension
        const { pathname } = new URL(url);
        if (path.extname(pathname) && !isSearchFile(pathname)) return next();
        serve({
          method: req.method ?? 'GET',
          url,
          ifNoneMatch: req.headers['if-none-match'] ?? null,
        })
          .then(async (page) => {
            if (!page) return next();
            res.writeHead(page.status, Object.fromEntries(page.headers));
            res.end(await page.text());
          })
          .catch(next);
      });
    },
  };
}

/**
 * What a page may load. Written into the built index.html, from where the finished pages take it
 * too. Pictures come from the media address, which can change in the settings of the server.
 */
function contentPolicy(api: string): Plugin {
  const { origin } = new URL(api);
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    // Components set sizes and positions in the element itself
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: https: ${origin}`,
    "font-src 'self' data:",
    `connect-src 'self' ${origin}`,
    "frame-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; ');
  return {
    name: 'content-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
        injectTo: 'head-prepend',
      },
    ],
  };
}

export default defineConfig(({ mode, isSsrBuild }) => {
  const env = loadEnv(mode, REPOSITORY, '');
  const isGallery = mode === 'gallery';
  return {
    plugins: [
      react(),
      tailwind(),
      contentPolicy(env.VITE_API_URL || 'http://localhost:4000'),
      ...(isGallery ? [] : [finishedPages(env.STORAGE_DIR || './apps/api/data/storage')]),
    ],
    // One .env file for the whole repository. Only VITE_ values reach the browser.
    envDir: REPOSITORY,
    server: { port: 5173, strictPort: true },
    preview: { port: isGallery ? 5174 : 5173, strictPort: true },
    // The API loads one file and needs none of our packages
    ssr: { noExternal: true },
    build: isSsrBuild
      ? { outDir: 'dist-render', copyPublicDir: false }
      : // Everything in dist is public, so no source maps
        { sourcemap: false, outDir: isGallery ? 'dist-gallery' : 'dist', manifest: !isGallery },
  };
});
