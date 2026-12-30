import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { afterAll, expect, it } from 'vitest';
import { loadConfig } from '../src/config';
import { processPicture } from '../src/modules/media/pictures';
import { createStore } from '../src/storage';

// The real buckets. Everything stays below one new folder and is removed at the end
const { storage } = loadConfig(process.env);
if (storage.kind !== 'r2') throw new Error('The R2 settings are missing');
const store = createStore(storage);
const folder = `test/${randomUUID()}`;
const keys = {
  picture: `${folder}/1.webp`,
  document: `${folder}/1.pdf`,
  page: `${folder}/current.json`,
};

afterAll(async () => {
  await store.remove('public', [keys.picture, keys.document]);
  await store.remove('private', [keys.document]);
  await store.remove('site', [keys.page]);
});

it('stores a picture that everyone can open', async () => {
  await store.check();
  const bytes = await sharp({ create: { width: 600, height: 400, channels: 3, background: 'red' } })
    .png()
    .toBuffer();
  const body = (await processPicture(bytes)).versions[0]?.body ?? Buffer.alloc(0);
  await store.put('public', { key: keys.picture, body, contentType: 'image/webp' });
  expect(await store.exists('public', keys.picture)).toBe(true);
  expect((await store.list('public')).map(({ key }) => key)).toContain(keys.picture);

  const response = await fetch(store.publicUrl(keys.picture));
  expect(response.status).toBe(200);
  expect(response.headers.get('content-type')).toBe('image/webp');
  expect(response.headers.get('cache-control')).toContain('immutable');
  expect(Buffer.from(await response.arrayBuffer()).equals(body)).toBe(true);
});

it('keeps a document closed, except through a signed link', async () => {
  const body = Buffer.from('%PDF-1.7 test');
  await store.put('private', { key: keys.document, body, contentType: 'application/pdf' });
  expect((await fetch(store.publicUrl(keys.document))).status).toBe(404);
  const url = await store.signedUrl(keys.document, { seconds: 2, filename: 'test.pdf' });
  expect((await fetch(url.split('?')[0] ?? '')).ok).toBe(false);
  const opened = await fetch(url);
  expect(opened.status).toBe(200);
  expect(opened.headers.get('content-disposition')).toContain('test.pdf');
  await new Promise((resolve) => setTimeout(resolve, 4000));
  expect((await fetch(url)).status).toBe(403);
});

it('replaces and reads the pointer of the website, and shows it to nobody else', async () => {
  await store.put('site', { key: keys.page, body: Buffer.from('1'), contentType: 'text/plain' });
  await store.put('site', { key: keys.page, body: Buffer.from('2'), contentType: 'text/plain' });
  expect(await store.read('site', keys.page)).toBe('2');
  expect((await fetch(store.publicUrl(keys.page))).status).toBe(404);
  expect(await store.read('site', `${folder}/missing`)).toBeNull();
});

it('removes files', async () => {
  await store.remove('private', [keys.document]);
  expect(await store.exists('private', keys.document)).toBe(false);
});
