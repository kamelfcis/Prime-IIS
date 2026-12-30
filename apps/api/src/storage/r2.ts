import { createHash } from 'node:crypto';
import { AwsClient } from 'aws4fetch';
import { attachment, CACHE_FOREVER, type ObjectStore, type R2Settings, type Bucket } from './index';

const TIMEOUT_MS = 30_000;
/** A health check should not pay for a request every few seconds. */
const CHECK_KEEP_MS = 60_000;

/** Cloudflare R2 through its S3 interface. */
export function createR2Store(settings: R2Settings): ObjectStore {
  const client = new AwsClient({
    accessKeyId: settings.accessKeyId,
    secretAccessKey: settings.secretAccessKey,
    service: 's3',
    region: 'auto',
    retries: 2,
  });
  const buckets: Record<Bucket, string> = {
    public: settings.publicBucket,
    private: settings.privateBucket,
    site: settings.siteBucket,
  };
  const address = (visibility: Bucket, key = '') =>
    `https://${settings.accountId}.r2.cloudflarestorage.com/${buckets[visibility]}/${key}`;

  async function call(
    method: string,
    url: string,
    init: RequestInit = {},
    mayMiss = method === 'HEAD',
  ): Promise<Response> {
    const response = await client.fetch(url, {
      ...init,
      method,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok || (mayMiss && response.status === 404)) return response;
    const code = /<Code>(\w+)<\/Code>/.exec(await response.text())?.[1] ?? '';
    throw new Error(`R2 answered ${response.status} ${code} to ${method}`);
  }

  async function listPage(visibility: Bucket, query: Record<string, string>) {
    const url = `${address(visibility)}?${new URLSearchParams({ 'list-type': '2', ...query })}`;
    const xml = await (await call('GET', url)).text();
    const read = (tag: string, from: string) =>
      new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(from)?.[1] ?? '';
    return {
      // Our keys hold only letters, numbers, dashes, dots and slashes, so nothing is escaped
      files: [...xml.matchAll(/<Contents>(.*?)<\/Contents>/gs)].map(([, part = '']) => ({
        key: read('Key', part),
        modifiedAt: new Date(read('LastModified', part)),
      })),
      next: read('IsTruncated', xml) === 'true' ? read('NextContinuationToken', xml) : null,
    };
  }

  let checkedAt = 0;
  return {
    async put(visibility, { key, body, contentType }) {
      await call('PUT', address(visibility, key), {
        body: new Uint8Array(body),
        headers: {
          'Content-Type': contentType,
          // R2 compares this with what arrived
          'X-Amz-Content-Sha256': createHash('sha256').update(body).digest('hex'),
          ...(visibility === 'public' ? { 'Cache-Control': CACHE_FOREVER } : {}),
        },
      });
    },
    async remove(visibility, keys) {
      await Promise.all(keys.map((key) => call('DELETE', address(visibility, key))));
    },
    async exists(visibility, key) {
      return (await call('HEAD', address(visibility, key))).ok;
    },
    async list(visibility) {
      const files: { key: string; modifiedAt: Date }[] = [];
      let next: string | null = '';
      while (next !== null) {
        const page = await listPage(visibility, next ? { 'continuation-token': next } : {});
        files.push(...page.files);
        next = page.next;
      }
      return files;
    },
    async read(visibility, key) {
      const response = await call('GET', address(visibility, key), {}, true);
      return response.ok ? response.text() : null;
    },
    async readBytes(visibility, key) {
      const response = await call('GET', address(visibility, key), {}, true);
      return response.ok ? Buffer.from(await response.arrayBuffer()) : null;
    },
    publicUrl: (key) => `${settings.publicBaseUrl}/${key}`,
    async signedUrl(key, { seconds, filename }) {
      const query = new URLSearchParams({
        'X-Amz-Expires': String(seconds),
        'response-content-disposition': attachment(filename),
      });
      const { url } = await client.sign(`${address('private', key)}?${query}`, {
        aws: { signQuery: true },
      });
      return url;
    },
    async check() {
      if (Date.now() - checkedAt < CHECK_KEEP_MS) return;
      await Promise.all(
        (['public', 'private', 'site'] as const).map((visibility) =>
          listPage(visibility, { 'max-keys': '1' }),
        ),
      );
      checkedAt = Date.now();
    },
  };
}
