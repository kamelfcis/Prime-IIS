import { CLIENT_HEADER, type Me, type Permission } from '@prime/shared';
import express, { Router, type Request, type Response } from 'express';
import { HttpError } from './errors';

/** "account" is anyone who is signed in, for their own account only. */
export type Access = 'public' | 'account' | Permission;
export type SignedInUser = Me & { sessionHash: string };
export type FindUser = (req: Request) => Promise<SignedInUser | null>;

type Method = 'get' | 'post' | 'patch' | 'put' | 'delete';
type Call<User> = { req: Request; res: Response; user: User };
type Options = {
  /** Takes a file as the body, up to this size. It is read only after the access check. */
  limitBytes?: number;
};
export type Route = {
  method: Method;
  path: string;
  access: Access;
  /** The result becomes the JSON answer. No result means 204. */
  handle: (call: Call<SignedInUser | null>) => unknown;
} & Options;

/** Declares one route. The access comes first, so it cannot be forgotten. */
export function route<A extends Access>(
  access: A,
  method: Method,
  path: string,
  handle: (call: Call<A extends 'public' ? null : SignedInUser>) => unknown,
  options: Options = {},
): Route {
  return { access, method, path, handle: handle as Route['handle'], ...options };
}

/** Throws unless this user may use a route with this access. */
export function requireAccess(access: Access, user: SignedInUser | null): void {
  if (access === 'public') return;
  if (!user) throw new HttpError('unauthenticated', 'Sign in first');
  if (access === 'account') return;
  if (user.mustChangePassword) {
    throw new HttpError('password_change_required', 'Change your password first');
  }
  if (!user.permissions.includes(access)) {
    throw new HttpError('forbidden', 'Your role does not allow this');
  }
}

/** Reads the whole body as bytes, whatever type the caller claims. */
async function readFile(req: Request, res: Response, limit: number): Promise<void> {
  // A JSON body was read before we got here, and it is not a file
  if (req.body !== undefined) throw new HttpError('bad_request', 'Send the file itself');
  await new Promise<void>((resolve, reject) => {
    express.raw({ type: () => true, limit })(req, res, (error?: unknown) =>
      error ? reject(error) : resolve(),
    );
  });
  if (!Buffer.isBuffer(req.body)) req.body = Buffer.alloc(0);
}

export function createRouter(routes: readonly Route[], findUser: FindUser): Router {
  const router = Router();
  for (const { method, path, access, handle, limitBytes } of routes) {
    router[method](path, async (req, res) => {
      // Together with SameSite cookies and the Origin check, this stops forged requests
      if (method !== 'get' && !req.get(CLIENT_HEADER)) {
        throw new HttpError('origin_not_allowed', `The ${CLIENT_HEADER} header is missing`);
      }
      res.setHeader('Cache-Control', 'no-store');
      const user = access === 'public' ? null : await findUser(req);
      requireAccess(access, user);
      if (limitBytes) await readFile(req, res, limitBytes);
      const result = await handle({ req, res, user });
      if (result === undefined) res.status(204).end();
      else if (Buffer.isBuffer(result)) res.send(result);
      else res.json(result);
    });
  }
  return router;
}
