import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config';

describe('loadConfig', () => {
  it('has safe defaults for development', () => {
    expect(loadConfig({})).toEqual({
      env: 'development',
      chromiumPath: null,
      email: null,
      host: '127.0.0.1',
      port: 4000,
      logLevel: 'info',
      webOrigins: [],
      hashSecret: expect.stringMatching(/^[0-9a-f]{64}$/),
      storage: {
        kind: 'local',
        folder: './apps/api/data/storage',
        baseUrl: 'http://localhost:4000',
      },
      websiteDir: './apps/web/dist-render',
      database: { url: 'file:./apps/api/data/primeiis.db', authToken: undefined },
    });
  });

  it('reads several origins', () => {
    const { webOrigins } = loadConfig({
      WEB_ORIGINS: 'https://www.example.com, https://staging.example.com',
    });
    expect(webOrigins).toEqual(['https://www.example.com', 'https://staging.example.com']);
  });

  it.each([
    ['a port that is not a number', { PORT: 'abc' }, 'PORT'],
    ['a wildcard origin', { WEB_ORIGINS: '*' }, 'WEB_ORIGINS'],
    ['an origin with a path', { WEB_ORIGINS: 'https://example.com/' }, 'WEB_ORIGINS'],
    ['production without origins', { NODE_ENV: 'production' }, 'WEB_ORIGINS'],
    ['production without R2', { NODE_ENV: 'production' }, 'R2_SECRET_ACCESS_KEY'],
    ['half of the R2 settings', { R2_ACCESS_KEY_ID: 'x' }, 'R2_PRIVATE_BUCKET'],
    [
      'one bucket for public and private files',
      { R2_PUBLIC_BUCKET: 'one-bucket', R2_PRIVATE_BUCKET: 'one-bucket' },
      'must not be the public bucket',
    ],
    [
      'website pages beside private files',
      { R2_PRIVATE_BUCKET: 'one-bucket', R2_SITE_BUCKET: 'one-bucket' },
      'must not be the private bucket',
    ],
    ['production without a secret', { NODE_ENV: 'production' }, 'HASH_SECRET'],
    ['a short secret', { HASH_SECRET: 'too short' }, 'HASH_SECRET'],
    ['production with a local file', { NODE_ENV: 'production' }, 'DATABASE_URL'],
    ['Turso without a token', { DATABASE_URL: 'libsql://x.turso.io' }, 'DATABASE_AUTH_TOKEN'],
    [
      'a database address that switches encryption off',
      { DATABASE_URL: 'libsql://x.turso.io:80?tls=0', DATABASE_AUTH_TOKEN: 'x' },
      'DATABASE_URL',
    ],
    ['an unknown database', { DATABASE_URL: 'postgres://x' }, 'DATABASE_URL'],
    [
      'production over http',
      { NODE_ENV: 'production', WEB_ORIGINS: 'http://example.com' },
      'WEB_ORIGINS',
    ],
  ])('refuses %s', (_name, env, setting) => {
    expect(() => loadConfig(env)).toThrow(setting);
  });

  it('does not repeat a wrong value in the error', () => {
    expect(() => loadConfig({ LOG_LEVEL: 'secret-value' })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('secret-value') }),
    );
  });
});
