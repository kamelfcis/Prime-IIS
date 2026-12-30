import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { access, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { repositoryRoot } from '@prime/database';
import express, { Router } from 'express';
import {
  attachment,
  type Bucket,
  CACHE_FOREVER,
  type LocalSettings,
  type ObjectStore,
} from './index';

/** Files on this computer, for development and tests. Production always uses R2. */
export function createLocalStore({ folder, baseUrl }: LocalSettings): ObjectStore {
  const root = path.resolve(repositoryRoot(), folder);
  const folderOf = (visibility: Bucket) => path.join(root, visibility);
  function fileOf(visibility: Bucket, key: string): string {
    const file = path.resolve(folderOf(visibility), key);
    if (!file.startsWith(folderOf(visibility) + path.sep)) throw new Error('A key left its folder');
    return file;
  }

  // Links end with the process. They live for minutes anyway
  const secret = randomBytes(32);
  const sign = (key: string, expires: string, filename: string) =>
    createHmac('sha256', secret)
      .update(JSON.stringify([key, expires, filename]))
      .digest('base64url');

  const router = Router();
  router.use(
    '/files/public',
    express.static(folderOf('public'), {
      index: false,
      redirect: false,
      setHeaders: (res) => {
        res.setHeader('Cache-Control', CACHE_FOREVER);
        // Previews of documents have no origin of their own, and these files are public anyway
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      },
    }),
  );
  router.get('/files/private/*key', (req, res, next) => {
    const key = (req.params.key as unknown as string[]).join('/');
    const { expires = '', name = '', signature = '' } = req.query as Record<string, string>;
    const expected = Buffer.from(sign(key, expires, name));
    const given = Buffer.from(String(signature));
    const valid =
      given.length === expected.length &&
      timingSafeEqual(given, expected) &&
      Number(expires) > Date.now();
    if (!valid) {
      res.status(403).end();
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Disposition', attachment(name));
    res.sendFile(key, { root: folderOf('private') }, (error) => error && next());
  });

  return {
    async put(visibility, { key, body }) {
      const file = fileOf(visibility, key);
      await mkdir(path.dirname(file), { recursive: true });
      // Nobody ever reads half a file
      const part = `${file}.${randomBytes(4).toString('hex')}.part`;
      await writeFile(part, body);
      await rename(part, file);
    },
    async remove(visibility, keys) {
      await Promise.all(keys.map((key) => rm(fileOf(visibility, key), { force: true })));
    },
    exists: (visibility, key) =>
      access(fileOf(visibility, key)).then(
        () => true,
        () => false,
      ),
    async list(visibility) {
      const base = folderOf(visibility);
      const entries = await readdir(base, { recursive: true, withFileTypes: true }).catch(
        (error: NodeJS.ErrnoException) => {
          if (error.code === 'ENOENT') return [];
          throw error;
        },
      );
      return Promise.all(
        entries
          .filter((entry) => entry.isFile())
          .map(async (entry) => {
            const file = path.join(entry.parentPath, entry.name);
            const key = path.relative(base, file).split(path.sep).join('/');
            return { key, modifiedAt: (await stat(file)).mtime };
          }),
      );
    },
    read: (visibility, key) =>
      readFile(fileOf(visibility, key), 'utf8').catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return null;
        throw error;
      }),
    readBytes: (visibility, key) =>
      readFile(fileOf(visibility, key)).catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return null;
        throw error;
      }),
    publicUrl: (key) => `${baseUrl}/files/public/${key}`,
    async signedUrl(key, { seconds, filename }) {
      const expires = String(Date.now() + seconds * 1000);
      const query = new URLSearchParams({
        expires,
        name: filename,
        signature: sign(key, expires, filename),
      });
      return `${baseUrl}/files/private/${key}?${query}`;
    },
    async check() {
      const probe = path.join(root, `.check-${randomBytes(4).toString('hex')}`);
      await mkdir(root, { recursive: true });
      await writeFile(probe, '');
      await rm(probe);
    },
    router,
  };
}
