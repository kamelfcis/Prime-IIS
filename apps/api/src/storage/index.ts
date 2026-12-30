import type { Router } from 'express';
import { createLocalStore } from './local';
import { createR2Store } from './r2';

export type Visibility = 'public' | 'private';
/** "site" holds the finished pages of the website. */
export type Bucket = Visibility | 'site';
export type StoredFile = { key: string; body: Buffer; contentType: string };

/** Where files live. The rest of the API does not know which kind it talks to. */
export type ObjectStore = {
  put: (bucket: Bucket, file: StoredFile) => Promise<void>;
  remove: (bucket: Bucket, keys: readonly string[]) => Promise<void>;
  exists: (bucket: Bucket, key: string) => Promise<boolean>;
  list: (bucket: Bucket) => Promise<{ key: string; modifiedAt: Date }[]>;
  /** A small text file, or null when it does not exist. */
  read: (bucket: Bucket, key: string) => Promise<string | null>;
  readBytes: (bucket: Bucket, key: string) => Promise<Buffer | null>;
  publicUrl: (key: string) => string;
  /** A download address for one private file that stops working by itself. */
  signedUrl: (key: string, options: { seconds: number; filename: string }) => Promise<string>;
  /** Throws when the storage cannot be used. */
  check: () => Promise<void>;
  /** Only for local files, which the API serves itself. */
  router?: Router;
};

export type R2Settings = {
  kind: 'r2';
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBucket: string;
  privateBucket: string;
  siteBucket: string;
  publicBaseUrl: string;
};
export type LocalSettings = { kind: 'local'; folder: string; baseUrl: string };
export type StorageSettings = R2Settings | LocalSettings;

/** Every save gets a new key, so a key never changes its content. */
export const CACHE_FOREVER = 'public, max-age=31536000, immutable';

/** Tells the browser to save the file under this name, in any language. */
export function attachment(filename: string): string {
  const plain = filename.replace(/[^\w. -]/g, '_');
  const encoded = encodeURIComponent(filename).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${plain}"; filename*=UTF-8''${encoded}`;
}

export const createStore = (settings: StorageSettings): ObjectStore =>
  settings.kind === 'r2' ? createR2Store(settings) : createLocalStore(settings);
