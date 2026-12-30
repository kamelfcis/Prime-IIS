import { createSiteServer } from '../edge/site-server';

type Context = {
  request: Request;
  env: { SITE: { get: (key: string) => Promise<{ text: () => Promise<string> } | null> } };
  next: () => Promise<Response>;
};
/** Lives as long as this copy of the function, so most visits need no storage at all. */
let serve: ReturnType<typeof createSiteServer> | undefined;

/** Cloudflare Pages calls this for every address that _routes.json does not exclude. */
export async function onRequest({ request, env, next }: Context): Promise<Response> {
  serve ??= createSiteServer({
    read: async (key) => (await env.SITE.get(key))?.text() ?? null,
  });
  const page = await serve({
    method: request.method,
    url: request.url,
    ifNoneMatch: request.headers.get('If-None-Match'),
  });
  return page ?? next();
}
