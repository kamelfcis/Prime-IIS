import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config';

describe('loadConfig', () => {
  it('has safe defaults for development', () => {
    expect(loadConfig({})).toEqual({
      env: 'development',
      host: '127.0.0.1',
      port: 4000,
      logLevel: 'info',
      webOrigins: [],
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
