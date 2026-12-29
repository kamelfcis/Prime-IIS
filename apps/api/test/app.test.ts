import { apiErrorSchema, CLIENT_HEADER, healthSchema, readinessSchema } from '@prime/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp } from '../src/app';
import { route } from '../src/http/routes';
import { createLogger } from '../src/logger';
import type { ReadinessCheck } from '../src/modules/health/routes';

const WEB = 'https://www.example.com';

function setup(readinessChecks: Record<string, ReadinessCheck> = {}) {
  const lines: string[] = [];
  const routes = [
    route('public', 'post', '/echo', ({ req }) =>
      z.object({ name: z.string().min(2) }).parse(req.body),
    ),
    route('public', 'get', '/crash', () => {
      throw new Error('database password is hunter2');
    }),
    route('public', 'get', '/crash-later', () => Promise.reject(new Error('async failure'))),
  ];
  const logger = createLogger('info', { write: (line) => void lines.push(line) });
  const app = createApp({ config: { webOrigins: [WEB] }, logger, readinessChecks, routes });
  return { api: request(app), logs: () => lines.join('') };
}

describe('health', () => {
  it('reports that the process runs', async () => {
    const res = await setup().api.get('/health').expect(200);
    expect(healthSchema.parse(res.body).status).toBe('ok');
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('is ready when every check passes', async () => {
    const res = await setup({ database: async () => {} })
      .api.get('/ready')
      .expect(200);
    expect(readinessSchema.parse(res.body)).toEqual({
      status: 'ready',
      checks: { database: 'ok' },
    });
  });

  it('is not ready when one check fails, and hides the reason', async () => {
    const { api, logs } = setup({
      database: () => Promise.reject(new Error('refused at 10.0.0.1')),
      storage: async () => {},
    });
    const res = await api.get('/ready').expect(503);
    expect(res.body).toEqual({
      status: 'not_ready',
      checks: { database: 'failed', storage: 'ok' },
    });
    expect(logs()).toContain('refused at 10.0.0.1');
  });
});

describe('errors', () => {
  it('answers unknown addresses in the common format', async () => {
    const res = await setup().api.get('/v1/nothing').expect(404);
    const { error } = apiErrorSchema.parse(res.body);
    expect(error.code).toBe('not_found');
    expect(error.requestId).toBe(res.headers['x-request-id']);
  });

  it('names the fields that are not valid', async () => {
    const res = await setup()
      .api.post('/v1/echo')
      .set(CLIENT_HEADER, 'test')
      .send({ name: 'a' })
      .expect(422);
    expect(apiErrorSchema.parse(res.body).error.fields).toHaveProperty('name');
  });

  it('refuses broken JSON', async () => {
    const res = await setup()
      .api.post('/v1/echo')
      .set(CLIENT_HEADER, 'test')
      .set('Content-Type', 'application/json')
      .send('{"name":')
      .expect(400);
    expect(apiErrorSchema.parse(res.body).error.code).toBe('bad_request');
  });

  it('refuses a body that is too large', async () => {
    const res = await setup()
      .api.post('/v1/echo')
      .set(CLIENT_HEADER, 'test')
      .send({ name: 'x'.repeat(200_000) })
      .expect(413);
    expect(apiErrorSchema.parse(res.body).error.code).toBe('payload_too_large');
  });

  it.each(['/v1/crash', '/v1/crash-later'])('hides details of a crash at %s', async (path) => {
    const { api, logs } = setup();
    const res = await api.get(path).expect(500);
    const { error } = apiErrorSchema.parse(res.body);
    expect(error).toMatchObject({ code: 'internal_error', message: 'Something went wrong' });
    expect(res.text).not.toMatch(/hunter2|async failure|\.ts/);
    expect(logs()).toContain(error.requestId);
  });
});

describe('other websites', () => {
  it('lets the approved website read answers', async () => {
    const res = await setup().api.get('/health').set('Origin', WEB);
    expect(res.headers['access-control-allow-origin']).toBe(WEB);
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('gives other websites no access', async () => {
    const res = await setup().api.get('/health').set('Origin', 'https://other.example');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('refuses changes from other websites', async () => {
    const res = await setup()
      .api.post('/v1/echo')
      .set(CLIENT_HEADER, 'test')
      .set('Origin', 'https://other.example')
      .send({ name: 'Mona' })
      .expect(403);
    expect(apiErrorSchema.parse(res.body).error.code).toBe('origin_not_allowed');
  });

  it('refuses a change without our own header', async () => {
    const res = await setup().api.post('/v1/echo').send({ name: 'Mona' }).expect(403);
    expect(apiErrorSchema.parse(res.body).error.code).toBe('origin_not_allowed');
  });

  it('accepts changes from the approved website', async () => {
    await setup()
      .api.post('/v1/echo')
      .set(CLIENT_HEADER, 'test')
      .set('Origin', WEB)
      .send({ name: 'Mona' })
      .expect(200);
  });
});

describe('headers and logs', () => {
  it('sends security headers and hides the framework', async () => {
    const { headers } = await setup().api.get('/health');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['strict-transport-security']).toBeDefined();
    expect(headers['x-powered-by']).toBeUndefined();
  });

  it('keeps cookies and query strings out of the log', async () => {
    const { api, logs } = setup();
    await api.get('/v1/nothing?email=mona@example.com').set('Cookie', 'session=abc123');
    expect(logs()).toContain('/v1/nothing');
    expect(logs()).not.toMatch(/mona@example\.com|abc123/);
  });
});
