import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createStore, type ObjectStore } from '../src/storage';

const SECRET = 'r2-secret-for-tests';
let requests: Request[] = [];
let answer: (request: Request) => Response;
let store: ObjectStore;

beforeEach(() => {
  requests = [];
  answer = () => new Response(null, { status: 200 });
  vi.stubGlobal('fetch', async (input: Request) => {
    requests.push(input);
    return answer(input);
  });
  store = createStore({
    kind: 'r2',
    accountId: 'a'.repeat(32),
    accessKeyId: 'key-id',
    secretAccessKey: SECRET,
    publicBucket: 'the-public',
    privateBucket: 'the-private',
    siteBucket: 'the-site',
    publicBaseUrl: 'https://assets.example.com',
  });
});
afterEach(() => vi.unstubAllGlobals());

const file = { key: 'services/x/1.webp', body: Buffer.from('abc'), contentType: 'image/webp' };

it('sends public and private files to their own bucket, signed and never with the secret', async () => {
  await store.put('public', file);
  await store.put('private', file);
  const host = `https://${'a'.repeat(32)}.r2.cloudflarestorage.com`;
  expect(requests.map(({ url }) => url)).toEqual([
    `${host}/the-public/services/x/1.webp`,
    `${host}/the-private/services/x/1.webp`,
  ]);
  const [open, closed] = requests;
  expect(open?.headers.get('authorization')).toMatch(/^AWS4-HMAC-SHA256 Credential=key-id\//);
  expect(open?.headers.get('x-amz-content-sha256')).toBe(
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  );
  expect(open?.headers.get('cache-control')).toContain('immutable');
  expect(closed?.headers.get('cache-control')).toBeNull();
  expect(JSON.stringify(requests.map(({ headers }) => [...headers]))).not.toContain(SECRET);
});

it('reads and replaces the small files of the website, which nobody may keep', async () => {
  await store.put('site', { ...file, key: 'current.json' });
  expect(requests[0]?.url).toContain('/the-site/current.json');
  expect(requests[0]?.headers.get('cache-control')).toBeNull();
  answer = () => new Response('{"version":"1"}');
  expect(await store.read('site', 'current.json')).toBe('{"version":"1"}');
  answer = () => new Response('<Error><Code>NoSuchKey</Code></Error>', { status: 404 });
  expect(await store.read('site', 'current.json')).toBeNull();
  // A missing bucket is a wrong setting, not an empty one
  await expect(store.list('site')).rejects.toThrow('404 NoSuchKey');
});

it('makes links that end and carry the file name', async () => {
  const url = new URL(await store.signedUrl('q/1.pdf', { seconds: 300, filename: 'عرض سعر.pdf' }));
  expect(url.pathname).toBe('/the-private/q/1.pdf');
  expect(url.searchParams.get('X-Amz-Expires')).toBe('300');
  expect(url.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/);
  expect(url.searchParams.get('response-content-disposition')).toBe(
    `attachment; filename="___ ___.pdf"; filename*=UTF-8''${encodeURIComponent('عرض سعر.pdf')}`,
  );
  expect(url.href).not.toContain(SECRET);
  expect(requests).toHaveLength(0);
});

it('reads a list of several pages', async () => {
  const page = (key: string, next?: string) =>
    new Response(
      `<ListBucketResult><IsTruncated>${Boolean(next)}</IsTruncated><Contents><Key>${key}</Key>` +
        `<LastModified>2026-12-30T00:00:00.000Z</LastModified></Contents>` +
        `${next ? `<NextContinuationToken>${next}</NextContinuationToken>` : ''}</ListBucketResult>`,
    );
  answer = ({ url }) =>
    url.includes('continuation-token=t%2B1') ? page('b/2') : page('a/1', 't+1');
  expect(await store.list('public')).toEqual([
    { key: 'a/1', modifiedAt: new Date('2026-12-30T00:00:00Z') },
    { key: 'b/2', modifiedAt: new Date('2026-12-30T00:00:00Z') },
  ]);
});

it('tells a missing file from a failure, and hides addresses in the error', async () => {
  answer = () => new Response(null, { status: 404 });
  expect(await store.exists('public', 'nothing')).toBe(false);
  answer = () => new Response('<Error><Code>AccessDenied</Code></Error>', { status: 403 });
  await expect(store.exists('public', 'x')).rejects.toThrow('R2 answered 403');
  await expect(store.put('public', file)).rejects.toThrow('R2 answered 403 AccessDenied to PUT');
});

it('checks all buckets, but not on every call', async () => {
  answer = () => new Response('<ListBucketResult/>');
  await store.check();
  await store.check();
  expect(requests).toHaveLength(3);
});
