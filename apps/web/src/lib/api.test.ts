import { healthSchema } from '@prime/shared';
import { describe, expect, it, vi } from 'vitest';
import { api } from './api';

const answer = (body: BodyInit, status: number) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(body, { status })),
  );

describe('api', () => {
  it('keeps the code and request id of an API error', async () => {
    answer(JSON.stringify({ error: { code: 'not_found', message: 'No', requestId: 'r-1' } }), 404);
    await expect(api('/x', healthSchema)).rejects.toMatchObject({
      code: 'not_found',
      requestId: 'r-1',
    });
  });

  it.each([
    ['an HTML error page', '<html></html>', 502],
    ['a success with the wrong shape', '{"status":"maybe"}', 200],
  ])('does not trust %s', async (_name, body, status) => {
    answer(body, status);
    await expect(api('/x', healthSchema)).rejects.toMatchObject({ code: 'unexpected_answer' });
  });

  it('reports a connection that breaks halfway', async () => {
    const stream = new ReadableStream({
      start: (controller) => controller.error(new TypeError('connection lost')),
    });
    answer(stream, 200);
    await expect(api('/x', healthSchema)).rejects.toMatchObject({ code: 'unreachable' });
  });

  it('keeps a cancellation as a cancellation', async () => {
    const abort = new AbortController();
    const stream = new ReadableStream({
      start(controller) {
        abort.abort();
        controller.error(abort.signal.reason);
      },
    });
    answer(stream, 200);
    await expect(api('/x', healthSchema, { signal: abort.signal })).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('reports an API that cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('failed')));
    await expect(api('/x', healthSchema)).rejects.toMatchObject({ code: 'unreachable' });
  });
});
